// DEVELOPMENT ONLY. Mock of residents/controller/ResidentController.java (admin endpoints).

import { adminContext, audit, flatRef, inScope, toResident } from '../context'
import type { MockDb, ResidencyRow } from '../db'
import { applySort, bodyOf, fail, matchesQuery, paginate, pageParams, route } from '../http'
import { newId } from '../prng'
import { normalizeMobile, todayLocal, trimToNull, Validator } from '../validate'

const SORT = ['createdAt', 'status', 'startDate']
const NOT_FOUND: [string, string] = ['RESIDENT_NOT_FOUND', 'This resident record does not exist.']
const OPEN = ['ACTIVE', 'PENDING']

function activeFlatOf(db: MockDb, flatId: string | undefined, societyId: string) {
  const flat = db.flats.find((f) => f.id === flatId)
  if (!flat || flat.societyId !== societyId || flat.status !== 'ACTIVE') {
    throw fail.field('INVALID_FLAT', 'flatId', 'Select an active flat of the same society.')
  }
  return flat
}

function ensureResidentMembership(db: MockDb, userId: string, societyId: string) {
  const m = db.memberships.find((x) => x.userId === userId && x.societyId === societyId && x.role === 'RESIDENT')
  if (m) m.status = 'ACTIVE'
  else db.memberships.push({ id: newId(), userId, societyId, role: 'RESIDENT', status: 'ACTIVE', createdAt: new Date().toISOString() })
}

/** When a person has no open flat left in the society, their resident membership ends too. */
function syncResidentMembership(db: MockDb, userId: string, societyId: string) {
  const open = db.residencies.some((r) => r.userId === userId && r.societyId === societyId && r.status === 'ACTIVE')
  const m = db.memberships.find((x) => x.userId === userId && x.societyId === societyId && x.role === 'RESIDENT')
  if (m && !open) m.status = 'INACTIVE'
}

function applyPrimary(db: MockDb, row: ResidencyRow, primary: boolean) {
  if (!primary) return
  for (const r of db.residencies) if (r.flatId === row.flatId && r.id !== row.id && r.status === 'ACTIVE') r.primary = false
  row.primary = true
}

route('GET', '/residents', ({ req, db }) => {
  const { societyId } = adminContext(db, req)
  const { page, size } = pageParams(req)
  const rows = db.residencies
    .filter((r) => r.societyId === societyId)
    .filter((r) => !req.query.status || r.status === req.query.status)
    .filter((r) => !req.query.flatId || r.flatId === req.query.flatId)
    .filter((r) => !req.query.towerId || db.flats.find((f) => f.id === r.flatId)?.towerId === req.query.towerId)
    .filter((r) => {
      if (!req.query.q) return true
      const u = db.users.find((x) => x.id === r.userId)!
      return matchesQuery(req.query.q, u.name, u.mobile, flatRef(db, r.flatId).label)
    })
  const sorted = applySort(rows, req.query.sort, SORT, (a, b) => b.createdAt.localeCompare(a.createdAt))
  const result = paginate(sorted, page, size)
  return { ...result, content: result.content.map((r) => toResident(db, r)) }
})

route('POST', '/residents', ({ req, db }) => {
  const { user: actor, societyId } = adminContext(db, req)
  const body = bodyOf<{ name: string; mobile: string; email: string; flatId: string; occupancy: 'OWNER' | 'TENANT'; primary: boolean; startDate: string }>(req)
  new Validator()
    .name(body.name)
    .required(body.mobile, 'mobile', 'Mobile number is required')
    .email(body.email)
    .required(body.flatId, 'flatId', 'flatId is required')
    .check(body.occupancy === 'OWNER' || body.occupancy === 'TENANT', 'occupancy', 'occupancy is required')
    .done()
  const mobile = normalizeMobile(body.mobile)
  const flat = activeFlatOf(db, body.flatId, societyId)
  let user = db.users.find((u) => u.mobile === mobile)
  if (!user) {
    user = { id: newId(), name: body.name!.trim(), mobile, countryCode: '+91', email: trimToNull(body.email), status: 'ACTIVE', superAdmin: false, profileComplete: true, createdAt: new Date().toISOString() }
    db.users.push(user)
  }
  if (db.residencies.some((r) => r.flatId === flat.id && r.userId === user!.id && OPEN.includes(r.status))) {
    throw fail.conflict('RESIDENT_ALREADY_LINKED', 'This person is already linked to the flat.')
  }
  const row: ResidencyRow = {
    id: newId(), userId: user.id, societyId, flatId: flat.id, occupancy: body.occupancy!, status: 'ACTIVE', primary: false,
    startDate: body.startDate || todayLocal(), endDate: null, endReason: null, approvedAt: new Date().toISOString(), createdAt: new Date().toISOString(),
  }
  const hasPrimary = db.residencies.some((r) => r.flatId === flat.id && r.status === 'ACTIVE' && r.primary)
  db.residencies.push(row)
  applyPrimary(db, row, body.primary ?? !hasPrimary)
  ensureResidentMembership(db, user.id, societyId)
  audit(db, societyId, actor, 'RESIDENT_CREATED', 'RESIDENT', row.id, `${user.name ?? mobile} added to ${flatRef(db, flat.id).label}`)
  return { status: 201, data: toResident(db, row) }
})

route('GET', '/residents/:id', ({ req, db }) => {
  const { societyId } = adminContext(db, req)
  return toResident(db, inScope(db.residencies.find((r) => r.id === req.params.id), societyId, NOT_FOUND))
})

route('PUT', '/residents/:id', ({ req, db }) => {
  const { user: actor, societyId } = adminContext(db, req)
  const row = inScope(db.residencies.find((r) => r.id === req.params.id), societyId, NOT_FOUND)
  const body = bodyOf<{ name: string; email: string; occupancy: 'OWNER' | 'TENANT'; primary: boolean }>(req)
  new Validator().name(body.name, 'name', false).email(body.email).done()
  const user = db.users.find((u) => u.id === row.userId)!
  if (body.name) user.name = body.name.trim()
  if (body.email !== undefined) user.email = trimToNull(body.email)
  if (body.occupancy) row.occupancy = body.occupancy
  if (body.primary !== undefined) {
    if (body.primary) applyPrimary(db, row, true)
    else row.primary = false
  }
  audit(db, societyId, actor, 'RESIDENT_UPDATED', 'RESIDENT', row.id, `${user.name} (${flatRef(db, row.flatId).label}) updated`)
  return toResident(db, row)
})

route('POST', '/residents/:id/approve', ({ req, db }) => {
  const { user: actor, societyId } = adminContext(db, req)
  const row = inScope(db.residencies.find((r) => r.id === req.params.id), societyId, NOT_FOUND)
  if (row.status !== 'PENDING') throw fail.conflict('RESIDENT_NOT_PENDING', 'This resident request has already been handled.')
  activeFlatOf(db, row.flatId, societyId)
  row.status = 'ACTIVE'
  row.approvedAt = new Date().toISOString()
  row.startDate = row.startDate ?? todayLocal()
  ensureResidentMembership(db, row.userId, societyId)
  const u = db.users.find((x) => x.id === row.userId)
  audit(db, societyId, actor, 'RESIDENT_APPROVED', 'RESIDENT', row.id, `${u?.name} approved for ${flatRef(db, row.flatId).label}`)
  return toResident(db, row)
})

route('POST', '/residents/:id/reject', ({ req, db }) => {
  const { user: actor, societyId } = adminContext(db, req)
  const row = inScope(db.residencies.find((r) => r.id === req.params.id), societyId, NOT_FOUND)
  if (row.status !== 'PENDING') throw fail.conflict('RESIDENT_NOT_PENDING', 'This resident request has already been handled.')
  const { reason } = bodyOf<{ reason: string }>(req)
  new Validator().maxLength(reason, 200, 'reason').done()
  row.status = 'REJECTED'
  row.endReason = trimToNull(reason)
  const u = db.users.find((x) => x.id === row.userId)
  audit(db, societyId, actor, 'RESIDENT_REJECTED', 'RESIDENT', row.id, `Request for ${u?.name} (${flatRef(db, row.flatId).label}) rejected`)
  return toResident(db, row)
})

route('POST', '/residents/:id/end', ({ req, db }) => {
  const { user: actor, societyId } = adminContext(db, req)
  const row = inScope(db.residencies.find((r) => r.id === req.params.id), societyId, NOT_FOUND)
  if (row.status !== 'ACTIVE') throw fail.conflict('RESIDENT_NOT_ACTIVE', 'This resident membership is not active.')
  const body = bodyOf<{ endDate: string; reason: string }>(req)
  row.status = 'ENDED'
  row.primary = false
  row.endDate = body.endDate || todayLocal()
  row.endReason = trimToNull(body.reason) ?? 'Moved out'
  syncResidentMembership(db, row.userId, societyId)
  const u = db.users.find((x) => x.id === row.userId)
  audit(db, societyId, actor, 'RESIDENT_ENDED', 'RESIDENT', row.id, `${u?.name} moved out of ${flatRef(db, row.flatId).label}`)
  return toResident(db, row)
})

route('POST', '/residents/:id/transfer', ({ req, db }) => {
  const { user: actor, societyId } = adminContext(db, req)
  const current = inScope(db.residencies.find((r) => r.id === req.params.id), societyId, NOT_FOUND)
  if (current.status !== 'ACTIVE') throw fail.conflict('RESIDENT_NOT_ACTIVE', 'This resident membership is not active.')
  const body = bodyOf<{ flatId: string; occupancy: 'OWNER' | 'TENANT'; startDate: string; reason: string }>(req)
  if (!body.flatId) throw fail.validation([{ field: 'flatId', message: 'flatId is required' }])
  const target = activeFlatOf(db, body.flatId, societyId)
  if (db.residencies.some((r) => r.flatId === target.id && r.userId === current.userId && OPEN.includes(r.status))) {
    throw fail.conflict('RESIDENT_ALREADY_LINKED', 'This person is already linked to the flat.')
  }
  const start = body.startDate || todayLocal()
  current.status = 'ENDED'
  current.endDate = start
  current.endReason = trimToNull(body.reason) ?? 'Transferred'
  const wasPrimary = current.primary
  current.primary = false
  const next: ResidencyRow = {
    id: newId(), userId: current.userId, societyId, flatId: target.id, occupancy: body.occupancy ?? current.occupancy, status: 'ACTIVE',
    primary: false, startDate: start, endDate: null, endReason: null, approvedAt: new Date().toISOString(), createdAt: new Date().toISOString(),
  }
  db.residencies.push(next)
  const hasPrimary = db.residencies.some((r) => r.flatId === target.id && r.status === 'ACTIVE' && r.primary)
  applyPrimary(db, next, wasPrimary || !hasPrimary)
  const u = db.users.find((x) => x.id === current.userId)
  audit(db, societyId, actor, 'RESIDENT_TRANSFERRED', 'RESIDENT', next.id, `${u?.name} moved from ${flatRef(db, current.flatId).label} to ${flatRef(db, target.id).label}`)
  return toResident(db, next)
})
