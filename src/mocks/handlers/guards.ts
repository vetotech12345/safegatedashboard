// DEVELOPMENT ONLY. Mock of guards/controller/GuardController.java.

import { adminContext, audit, flatRef, gateRef, inScope, requireAdmin, toAssignment, toGuard } from '../context'
import type { GuardRow, MockDb } from '../db'
import { applySort, bodyOf, fail, matchesQuery, paginate, pageParams, route } from '../http'
import { newId } from '../prng'
import { normalizeMobile, trimToNull, Validator } from '../validate'

const GUARD_NOT_FOUND: [string, string] = ['GUARD_NOT_FOUND', 'This guard does not exist.']
const GATE_NOT_FOUND: [string, string] = ['GATE_NOT_FOUND', 'This gate does not exist.']
/** security/GuardPermission.java (V9 adds VEHICLE_ENTRY; a guard created without a list gets all four). */
const PERMS = ['VISITOR_ENTRY', 'DELIVERY_ENTRY', 'STAFF_ATTENDANCE', 'VEHICLE_ENTRY'] as const
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/
const GATE_TYPES = ['MAIN', 'SERVICE', 'PEDESTRIAN', 'VEHICLE', 'OTHER']

function hhmm(value: unknown) {
  return typeof value === 'string' && value ? value.slice(0, 5) : null
}

function activeGate(db: MockDb, gateId: string, societyId: string) {
  const gate = inScope(db.gates.find((g) => g.id === gateId), societyId, GATE_NOT_FOUND)
  if (gate.status !== 'ACTIVE') throw fail.field('GATE_INACTIVE', 'gateId', 'This gate is not active.')
  return gate
}

function assign(db: MockDb, guard: GuardRow, gateId: string, shiftName: unknown, shiftStart: unknown, shiftEnd: unknown) {
  const now = new Date().toISOString()
  for (const a of db.assignments) {
    if (a.guardId === guard.id && a.active) {
      a.active = false
      a.validUntil = now
    }
  }
  const row = { id: newId(), guardId: guard.id, gateId, shiftName: trimToNull(shiftName), shiftStart: hhmm(shiftStart), shiftEnd: hhmm(shiftEnd), active: true, validFrom: now, validUntil: null }
  db.assignments.push(row)
  return row
}

route('GET', '/guards', ({ req, db }) => {
  const { societyId } = adminContext(db, req)
  const { page, size } = pageParams(req)
  const rows = db.guards
    .filter((g) => g.societyId === societyId)
    .filter((g) => !req.query.status || g.status === req.query.status)
    .filter((g) => {
      const u = db.users.find((x) => x.id === g.userId)!
      return matchesQuery(req.query.q, u.name, u.mobile, g.employeeCode, g.agencyName)
    })
  const sorted = applySort(rows, req.query.sort, ['createdAt', 'employeeCode', 'status'], (a, b) => b.createdAt.localeCompare(a.createdAt))
  const result = paginate(sorted, page, size)
  return { ...result, content: result.content.map((g) => toGuard(db, g.id)) }
})

route('POST', '/guards', ({ req, db }) => {
  const body = bodyOf<{
    societyId: string; name: string; mobile: string; employeeCode: string; agencyName: string; permissions: string[]
    gateId: string; shiftName: string; shiftStart: string; shiftEnd: string
  }>(req)
  const { user: actor, societyId } = adminContext(db, req, body.societyId)
  // GuardService.create: posting the new guard to a gate is an assignment.
  if (body.gateId) requireAdmin(db, actor, societyId, 'GUARD_ASSIGN')
  new Validator()
    .name(body.name)
    .required(body.mobile, 'mobile', 'Mobile number is required')
    .maxLength(body.employeeCode, 30, 'employeeCode')
    .maxLength(body.agencyName, 100, 'agencyName')
    .maxLength(body.shiftName, 40, 'shiftName')
    .check(!body.shiftStart || TIME_RE.test(body.shiftStart), 'shiftStart', 'Use HH:mm')
    .check(!body.shiftEnd || TIME_RE.test(body.shiftEnd), 'shiftEnd', 'Use HH:mm')
    .done()
  const mobile = normalizeMobile(body.mobile)
  let user = db.users.find((u) => u.mobile === mobile)
  if (user && db.guards.some((g) => g.userId === user!.id && g.societyId === societyId)) {
    throw fail.field('GUARD_ALREADY_EXISTS', 'mobile', 'This person is already a guard in the society.', 409)
  }
  if (body.gateId) activeGate(db, body.gateId, societyId)
  if (!user) {
    user = { id: newId(), name: body.name!.trim(), mobile, countryCode: '+91', email: null, status: 'ACTIVE', superAdmin: false, profileComplete: true, createdAt: new Date().toISOString() }
    db.users.push(user)
  }
  const m = db.memberships.find((x) => x.userId === user!.id && x.societyId === societyId && x.role === 'GUARD')
  if (m) m.status = 'ACTIVE'
  else db.memberships.push({ id: newId(), userId: user.id, societyId, role: 'GUARD', status: 'ACTIVE', createdAt: new Date().toISOString() })
  const guard: GuardRow = {
    id: newId(), societyId, userId: user.id, employeeCode: trimToNull(body.employeeCode), agencyName: trimToNull(body.agencyName), status: 'ACTIVE',
    onDuty: false, dutyChangedAt: null,
    permissions: body.permissions?.length ? PERMS.filter((p) => body.permissions!.includes(p)) : [...PERMS],
    createdAt: new Date().toISOString(),
  }
  db.guards.push(guard)
  if (body.gateId) assign(db, guard, body.gateId, body.shiftName, body.shiftStart, body.shiftEnd)
  audit(db, societyId, actor, 'GUARD_CREATED', 'GUARD', guard.id, `${user.name} registered as a guard`)
  return { status: 201, data: toGuard(db, guard.id) }
})

route('GET', '/guards/:id', ({ req, db }) => {
  const { societyId } = adminContext(db, req)
  return toGuard(db, inScope(db.guards.find((g) => g.id === req.params.id), societyId, GUARD_NOT_FOUND).id)
})

route('PUT', '/guards/:id', ({ req, db }) => {
  const { user: actor, societyId } = adminContext(db, req)
  const guard = inScope(db.guards.find((g) => g.id === req.params.id), societyId, GUARD_NOT_FOUND)
  const body = bodyOf<{ name: string; employeeCode: string; agencyName: string; permissions: string[] }>(req)
  new Validator().name(body.name, 'name', false).maxLength(body.employeeCode, 30, 'employeeCode').maxLength(body.agencyName, 100, 'agencyName').done()
  const user = db.users.find((u) => u.id === guard.userId)!
  if (body.name) user.name = body.name.trim()
  if (body.employeeCode !== undefined) guard.employeeCode = trimToNull(body.employeeCode)
  if (body.agencyName !== undefined) guard.agencyName = trimToNull(body.agencyName)
  if (body.permissions) guard.permissions = PERMS.filter((p) => body.permissions!.includes(p))
  audit(db, societyId, actor, 'GUARD_UPDATED', 'GUARD', guard.id, `${user.name} updated`)
  return toGuard(db, guard.id)
})

route('PATCH', '/guards/:id/status', ({ req, db }) => {
  const { user: actor, societyId } = adminContext(db, req)
  const guard = inScope(db.guards.find((g) => g.id === req.params.id), societyId, GUARD_NOT_FOUND)
  const { status, reason } = bodyOf<{ status: 'ACTIVE' | 'INACTIVE'; reason: string }>(req)
  if (status !== 'ACTIVE' && status !== 'INACTIVE') throw fail.validation([{ field: 'status', message: 'status is required' }])
  guard.status = status
  if (status === 'INACTIVE') {
    guard.onDuty = false
    guard.dutyChangedAt = new Date().toISOString()
  }
  const m = db.memberships.find((x) => x.userId === guard.userId && x.societyId === societyId && x.role === 'GUARD')
  if (m) m.status = status
  const user = db.users.find((u) => u.id === guard.userId)!
  audit(db, societyId, actor, 'GUARD_STATUS_CHANGED', 'GUARD', guard.id, `${user.name} ${status === 'ACTIVE' ? 'activated' : 'deactivated'}${reason ? `: ${reason}` : ''}`)
  return toGuard(db, guard.id)
})

route('POST', '/guards/:id/assignments', ({ req, db }) => {
  const { user: actor, societyId } = adminContext(db, req)
  const guard = inScope(db.guards.find((g) => g.id === req.params.id), societyId, GUARD_NOT_FOUND)
  const body = bodyOf<{ gateId: string; shiftName: string; shiftStart: string; shiftEnd: string }>(req)
  new Validator()
    .required(body.gateId, 'gateId', 'gateId is required')
    .maxLength(body.shiftName, 40, 'shiftName')
    .check(!body.shiftStart || TIME_RE.test(body.shiftStart), 'shiftStart', 'Use HH:mm')
    .check(!body.shiftEnd || TIME_RE.test(body.shiftEnd), 'shiftEnd', 'Use HH:mm')
    .done()
  const gate = activeGate(db, body.gateId!, societyId)
  const row = assign(db, guard, gate.id, body.shiftName, body.shiftStart, body.shiftEnd)
  const user = db.users.find((u) => u.id === guard.userId)!
  audit(db, societyId, actor, 'GUARD_ASSIGNED', 'GUARD', guard.id, `${user.name} assigned to ${gate.name}${row.shiftName ? ` (${row.shiftName})` : ''}`)
  return toGuard(db, guard.id)
})

route('GET', '/guards/:id/assignments', ({ req, db }) => {
  const { societyId } = adminContext(db, req)
  const guard = inScope(db.guards.find((g) => g.id === req.params.id), societyId, GUARD_NOT_FOUND)
  return db.assignments
    .filter((a) => a.guardId === guard.id)
    .sort((a, b) => b.validFrom.localeCompare(a.validFrom))
    .map((a) => toAssignment(db, a.id))
})

route('GET', '/guards/:id/activity', ({ req, db }) => {
  const { societyId } = adminContext(db, req)
  const guard = inScope(db.guards.find((g) => g.id === req.params.id), societyId, GUARD_NOT_FOUND)
  const name = db.users.find((u) => u.id === guard.userId)?.name
  const items: { at: string; kind: string; title: string; referenceId: string | null; status: string | null }[] = []
  for (const v of db.visitors) {
    if (v.societyId !== societyId) continue
    for (const e of v.history) {
      if (e.actor === name && (e.status === 'PENDING' || e.status === 'CHECKED_IN' || e.status === 'CHECKED_OUT' || e.status === 'CANCELLED')) {
        items.push({ at: e.at, kind: 'VISITOR', title: `${e.title} · ${v.name} (${flatRef(db, v.flatId).label})`, referenceId: v.id, status: e.status })
      }
    }
  }
  for (const d of db.deliveries) {
    if (d.createdByGuardId !== guard.id) continue
    items.push({ at: d.requestedAt, kind: 'DELIVERY', title: `${d.company} delivery for ${flatRef(db, d.flatId).label}`, referenceId: d.id, status: d.approvalStatus })
  }
  for (const a of db.attendance) {
    if (a.recordedByGuardId !== guard.id) continue
    const staff = db.staff.find((s) => s.id === a.staffId)
    items.push({ at: a.checkInAt, kind: 'STAFF', title: `${staff?.name ?? 'Staff'} checked in at ${gateRef(db, a.gateId)?.name ?? 'gate'}`, referenceId: a.staffId, status: 'INSIDE' })
  }
  for (const d of db.dutyLogs.filter((x) => x.guardId === guard.id)) {
    items.push({ at: d.startedAt, kind: 'DUTY', title: 'Started shift', referenceId: null, status: 'ON_DUTY' })
    if (d.endedAt) items.push({ at: d.endedAt, kind: 'DUTY', title: 'Ended shift', referenceId: null, status: 'OFF_DUTY' })
  }
  items.sort((a, b) => b.at.localeCompare(a.at))
  const { page, size } = pageParams(req)
  return paginate(items, page, size)
})

route('GET', '/gates', ({ req, db }) => {
  const { societyId } = adminContext(db, req)
  return db.gates.filter((g) => g.societyId === societyId).sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.name.localeCompare(b.name))
})

route('POST', '/gates', ({ req, db }) => {
  const body = bodyOf<{ societyId: string; name: string; gateType: string }>(req)
  const { user, societyId } = adminContext(db, req, body.societyId)
  new Validator().required(body.name, 'name', 'Gate name is required').maxLength(body.name, 60, 'name').check(!body.gateType || GATE_TYPES.includes(body.gateType), 'gateType', 'Invalid gate type').done()
  if (db.gates.some((g) => g.societyId === societyId && g.name.toLowerCase() === body.name!.trim().toLowerCase())) {
    throw fail.field('GATE_NAME_TAKEN', 'name', 'A gate with this name already exists.', 409)
  }
  const gate = { id: newId(), societyId, name: body.name!.trim(), gateType: (body.gateType ?? 'MAIN') as MockDb['gates'][number]['gateType'], status: 'ACTIVE' as const, createdAt: new Date().toISOString() }
  db.gates.push(gate)
  audit(db, societyId, user, 'GATE_CREATED', 'GATE', gate.id, `Gate ${gate.name} created`)
  return { status: 201, data: gate }
})

route('PUT', '/gates/:id', ({ req, db }) => {
  const { user, societyId } = adminContext(db, req)
  const gate = inScope(db.gates.find((g) => g.id === req.params.id), societyId, GATE_NOT_FOUND)
  const body = bodyOf<{ name: string; gateType: string }>(req)
  new Validator().required(body.name, 'name', 'Gate name is required').maxLength(body.name, 60, 'name').done()
  if (db.gates.some((g) => g.societyId === societyId && g.id !== gate.id && g.name.toLowerCase() === body.name!.trim().toLowerCase())) {
    throw fail.field('GATE_NAME_TAKEN', 'name', 'A gate with this name already exists.', 409)
  }
  gate.name = body.name!.trim()
  if (body.gateType && GATE_TYPES.includes(body.gateType)) gate.gateType = body.gateType as typeof gate.gateType
  audit(db, societyId, user, 'GATE_UPDATED', 'GATE', gate.id, `Gate ${gate.name} updated`)
  return gate
})

route('PATCH', '/gates/:id/status', ({ req, db }) => {
  const { user, societyId } = adminContext(db, req)
  const gate = inScope(db.gates.find((g) => g.id === req.params.id), societyId, GATE_NOT_FOUND)
  const { status } = bodyOf<{ status: 'ACTIVE' | 'INACTIVE' }>(req)
  if (status !== 'ACTIVE' && status !== 'INACTIVE') throw fail.validation([{ field: 'status', message: 'status is required' }])
  gate.status = status
  audit(db, societyId, user, 'GATE_STATUS_CHANGED', 'GATE', gate.id, `Gate ${gate.name} ${status === 'ACTIVE' ? 'activated' : 'deactivated'}`)
  return gate
})
