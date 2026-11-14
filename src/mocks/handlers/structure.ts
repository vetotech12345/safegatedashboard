// DEVELOPMENT ONLY. Mock of flats/controller/FlatController.java (towers, wings, flats).

import { adminContext, audit, authenticate, currentSocietyId, flatRef, inScope, toFlat, toTower, userName } from '../context'
import type { FlatRow, MockDb } from '../db'
import { applySort, bodyOf, fail, paginate, pageParams, route } from '../http'
import { newId } from '../prng'
import { trimToNull, Validator } from '../validate'

const FLAT_SORT = ['flatNumber', 'floorNumber', 'createdAt']
const TOWER_NOT_FOUND: [string, string] = ['TOWER_NOT_FOUND', 'This tower does not exist.']
const FLAT_NOT_FOUND: [string, string] = ['FLAT_NOT_FOUND', 'This flat does not exist.']

function flatNumberTaken(db: MockDb, towerId: string, wingId: string | null, flatNumber: string, exceptId?: string) {
  return db.flats.some(
    (f) => f.towerId === towerId && (f.wingId ?? null) === (wingId ?? null) && f.flatNumber.toUpperCase() === flatNumber.toUpperCase() && f.id !== exceptId,
  )
}

/** FlatDtos.BulkCreateFlatsRequest numbering: floor 12 unit 4 → "1204"; ground → "G04"; basement 1 → "B104". */
function flatNumberFor(floor: number, unit: number) {
  const u = String(unit).padStart(2, '0')
  if (floor === 0) return `G${u}`
  if (floor < 0) return `B${Math.abs(floor)}${u}`
  return `${floor}${u}`
}

route('GET', '/towers', ({ req, db }) => {
  const { societyId } = adminContext(db, req)
  return db.towers
    .filter((t) => t.societyId === societyId)
    .sort((a, b) => a.code.localeCompare(b.code, 'en', { numeric: true }))
    .map((t) => toTower(db, t.id))
})

route('POST', '/towers', ({ req, db }) => {
  const body = bodyOf<{ societyId: string; code: string; name: string; floorCount: number | null }>(req)
  const { user, societyId } = adminContext(db, req, body.societyId)
  new Validator()
    .required(body.code, 'code', 'Tower code is required')
    .check(!body.code || /^[A-Za-z0-9-]{1,10}$/.test(body.code), 'code', 'Code must be 1-10 letters, digits or hyphens')
    .required(body.name, 'name', 'Tower name is required')
    .maxLength(body.name, 60, 'name')
    .check(body.floorCount == null || (Number.isInteger(body.floorCount) && body.floorCount >= 0 && body.floorCount <= 200), 'floorCount', 'must be between 0 and 200')
    .done()
  const code = body.code!.trim().toUpperCase()
  if (db.towers.some((t) => t.societyId === societyId && t.code === code)) {
    throw fail.field('TOWER_CODE_TAKEN', 'code', 'A tower with this code already exists in the society.', 409)
  }
  const tower = { id: newId(), societyId, code, name: body.name!.trim(), floorCount: body.floorCount ?? null, status: 'ACTIVE' as const, createdAt: new Date().toISOString() }
  db.towers.push(tower)
  audit(db, societyId, user, 'TOWER_CREATED', 'TOWER', tower.id, `Tower ${tower.name} created`)
  return { status: 201, data: toTower(db, tower.id) }
})

route('PUT', '/towers/:id', ({ req, db }) => {
  const { user, societyId } = adminContext(db, req)
  const tower = inScope(db.towers.find((t) => t.id === req.params.id), societyId, TOWER_NOT_FOUND)
  const body = bodyOf<{ code: string; name: string; floorCount: number | null; status: 'ACTIVE' | 'INACTIVE' }>(req)
  new Validator()
    .required(body.code, 'code', 'Tower code is required')
    .check(!body.code || /^[A-Za-z0-9-]{1,10}$/.test(body.code), 'code', 'Code must be 1-10 letters, digits or hyphens')
    .required(body.name, 'name', 'Tower name is required')
    .check(body.floorCount == null || (Number.isInteger(body.floorCount) && body.floorCount >= 0 && body.floorCount <= 200), 'floorCount', 'must be between 0 and 200')
    .done()
  const code = body.code!.trim().toUpperCase()
  if (db.towers.some((t) => t.societyId === societyId && t.code === code && t.id !== tower.id)) {
    throw fail.field('TOWER_CODE_TAKEN', 'code', 'A tower with this code already exists in the society.', 409)
  }
  Object.assign(tower, { code, name: body.name!.trim(), floorCount: body.floorCount ?? null, status: body.status ?? tower.status })
  audit(db, societyId, user, 'TOWER_UPDATED', 'TOWER', tower.id, `Tower ${tower.name} updated`)
  return toTower(db, tower.id)
})

route('GET', '/towers/:id/wings', ({ req, db }) => {
  const { societyId } = adminContext(db, req)
  const tower = inScope(db.towers.find((t) => t.id === req.params.id), societyId, TOWER_NOT_FOUND)
  return db.wings.filter((w) => w.towerId === tower.id)
})

route('POST', '/towers/:id/wings', ({ req, db }) => {
  const { user, societyId } = adminContext(db, req)
  const tower = inScope(db.towers.find((t) => t.id === req.params.id), societyId, TOWER_NOT_FOUND)
  const { name } = bodyOf<{ name: string }>(req)
  new Validator().required(name, 'name', 'Wing name is required').maxLength(name, 40, 'name').done()
  if (db.wings.some((w) => w.towerId === tower.id && w.name.toLowerCase() === name!.trim().toLowerCase())) {
    throw fail.field('WING_NAME_TAKEN', 'name', 'A wing with this name already exists in the tower.', 409)
  }
  const wing = { id: newId(), towerId: tower.id, name: name!.trim() }
  db.wings.push(wing)
  audit(db, societyId, user, 'WING_CREATED', 'WING', wing.id, `Wing ${wing.name} added to ${tower.name}`)
  return { status: 201, data: wing }
})

route('GET', '/flats', ({ req, db }) => {
  const { societyId } = adminContext(db, req)
  const { page, size } = pageParams(req)
  const q = req.query.q?.toLowerCase().trim()
  const rows = db.flats
    .filter((f) => f.societyId === societyId)
    .filter((f) => !req.query.towerId || f.towerId === req.query.towerId)
    .filter((f) => !req.query.wingId || f.wingId === req.query.wingId)
    .filter((f) => !req.query.status || f.status === req.query.status)
    .filter((f) => !q || flatRef(db, f.id).label.toLowerCase().includes(q) || f.flatNumber.toLowerCase().includes(q))
  const towerOrder = (f: FlatRow) => db.towers.find((t) => t.id === f.towerId)?.code ?? ''
  const sorted = applySort(rows, req.query.sort, FLAT_SORT, (a, b) =>
    towerOrder(a).localeCompare(towerOrder(b), 'en', { numeric: true }) || a.floorNumber - b.floorNumber || a.flatNumber.localeCompare(b.flatNumber, 'en', { numeric: true }),
  )
  const result = paginate(sorted, page, size)
  return { ...result, content: result.content.map((f) => toFlat(db, f.id)) }
})

function validateFlat(body: Partial<{ floorNumber: number; flatNumber: string; flatType: string; areaSqft: number }>) {
  new Validator()
    .check(Number.isInteger(body.floorNumber) && body.floorNumber! >= -5 && body.floorNumber! <= 200, 'floorNumber', 'Floor is required')
    .required(body.flatNumber, 'flatNumber', 'Flat number is required')
    .check(!body.flatNumber || /^[A-Za-z0-9/-]{1,20}$/.test(body.flatNumber), 'flatNumber', 'Flat number may contain letters, digits, / and -')
    .maxLength(body.flatType, 20, 'flatType')
    .check(body.areaSqft == null || (Number.isInteger(body.areaSqft) && body.areaSqft > 0), 'areaSqft', 'must be greater than 0')
    .done()
}

route('POST', '/flats', ({ req, db }) => {
  const { user, societyId } = adminContext(db, req)
  const body = bodyOf<{ towerId: string; wingId: string | null; floorNumber: number; flatNumber: string; flatType: string; areaSqft: number }>(req)
  if (!body.towerId) throw fail.validation([{ field: 'towerId', message: 'towerId is required' }])
  const tower = inScope(db.towers.find((t) => t.id === body.towerId), societyId, TOWER_NOT_FOUND)
  validateFlat(body)
  if (body.wingId && !db.wings.some((w) => w.id === body.wingId && w.towerId === tower.id)) throw fail.notFound('WING_NOT_FOUND', 'This wing does not exist.')
  const flatNumber = body.flatNumber!.trim().toUpperCase()
  if (flatNumberTaken(db, tower.id, body.wingId ?? null, flatNumber)) {
    throw fail.field('FLAT_NUMBER_TAKEN', 'flatNumber', 'A flat with this number already exists in the tower.', 409)
  }
  const flat: FlatRow = {
    id: newId(), societyId, towerId: tower.id, wingId: body.wingId ?? null, floorNumber: body.floorNumber!, flatNumber,
    flatType: trimToNull(body.flatType), areaSqft: body.areaSqft ?? null, status: 'ACTIVE', createdAt: new Date().toISOString(),
  }
  db.flats.push(flat)
  audit(db, societyId, user, 'FLAT_CREATED', 'FLAT', flat.id, `Flat ${flatRef(db, flat.id).label} created`)
  return { status: 201, data: toFlat(db, flat.id, 'created') }
})

route('POST', '/flats/bulk', ({ req, db }) => {
  const { user, societyId } = adminContext(db, req)
  const body = bodyOf<{ towerId: string; wingId: string | null; fromFloor: number; toFloor: number; unitsPerFloor: number; flatType: string }>(req)
  const tower = inScope(db.towers.find((t) => t.id === body.towerId), societyId, TOWER_NOT_FOUND)
  new Validator()
    .check(Number.isInteger(body.fromFloor) && body.fromFloor! >= -5 && body.fromFloor! <= 200, 'fromFloor', 'must be between -5 and 200')
    .check(Number.isInteger(body.toFloor) && body.toFloor! >= -5 && body.toFloor! <= 200, 'toFloor', 'must be between -5 and 200')
    .check(body.toFloor! >= body.fromFloor!, 'toFloor', 'To floor must not be below from floor')
    .check(Number.isInteger(body.unitsPerFloor) && body.unitsPerFloor! >= 1 && body.unitsPerFloor! <= 50, 'unitsPerFloor', 'must be between 1 and 50')
    .done()
  let created = 0
  const skippedNumbers: string[] = []
  for (let floor = body.fromFloor!; floor <= body.toFloor!; floor++) {
    for (let unit = 1; unit <= body.unitsPerFloor!; unit++) {
      const number = flatNumberFor(floor, unit)
      if (flatNumberTaken(db, tower.id, body.wingId ?? null, number)) {
        skippedNumbers.push(number)
        continue
      }
      db.flats.push({ id: newId(), societyId, towerId: tower.id, wingId: body.wingId ?? null, floorNumber: floor, flatNumber: number, flatType: trimToNull(body.flatType), areaSqft: null, status: 'ACTIVE', createdAt: new Date().toISOString() })
      created++
    }
  }
  if (tower.floorCount == null || tower.floorCount < body.toFloor!) tower.floorCount = Math.max(tower.floorCount ?? 0, body.toFloor!)
  audit(db, societyId, user, 'FLATS_BULK_CREATED', 'TOWER', tower.id, `${created} flats created in ${tower.name}${skippedNumbers.length ? ` (${skippedNumbers.length} skipped)` : ''}`)
  return { status: 201, data: { created, skipped: skippedNumbers.length, skippedNumbers } }
})

route('GET', '/flats/:id', ({ req, db }) => {
  const user = authenticate(db, req)
  const flat = db.flats.find((f) => f.id === req.params.id)
  const societyId = currentSocietyId(db, user, req)
  inScope(flat, societyId, FLAT_NOT_FOUND)
  adminContext(db, req)
  return toFlat(db, flat!.id, 'detail')
})

route('PUT', '/flats/:id', ({ req, db }) => {
  const { user, societyId } = adminContext(db, req)
  const flat = inScope(db.flats.find((f) => f.id === req.params.id), societyId, FLAT_NOT_FOUND)
  const body = bodyOf<{ wingId: string | null; floorNumber: number; flatNumber: string; flatType: string; areaSqft: number }>(req)
  validateFlat(body)
  const flatNumber = body.flatNumber!.trim().toUpperCase()
  if (flatNumberTaken(db, flat.towerId, body.wingId ?? null, flatNumber, flat.id)) {
    throw fail.field('FLAT_NUMBER_TAKEN', 'flatNumber', 'A flat with this number already exists in the tower.', 409)
  }
  Object.assign(flat, { wingId: body.wingId ?? null, floorNumber: body.floorNumber, flatNumber, flatType: trimToNull(body.flatType), areaSqft: body.areaSqft ?? null })
  audit(db, societyId, user, 'FLAT_UPDATED', 'FLAT', flat.id, `Flat ${flatRef(db, flat.id).label} updated`)
  return toFlat(db, flat.id)
})

route('PATCH', '/flats/:id/status', ({ req, db }) => {
  const { user, societyId } = adminContext(db, req)
  const flat = inScope(db.flats.find((f) => f.id === req.params.id), societyId, FLAT_NOT_FOUND)
  const { status, reason } = bodyOf<{ status: 'ACTIVE' | 'INACTIVE'; reason: string }>(req)
  if (status !== 'ACTIVE' && status !== 'INACTIVE') throw fail.validation([{ field: 'status', message: 'status is required' }])
  if (status === 'INACTIVE' && db.residencies.some((r) => r.flatId === flat.id && r.status === 'ACTIVE')) {
    throw fail.conflict('DATA_CONFLICT', 'Move the residents out before deactivating this flat.')
  }
  flat.status = status
  audit(db, societyId, user, 'FLAT_STATUS_CHANGED', 'FLAT', flat.id, `Flat ${flatRef(db, flat.id).label} ${status === 'ACTIVE' ? 'activated' : 'deactivated'}${reason ? `: ${reason}` : ''}`)
  return toFlat(db, flat.id)
})

route('GET', '/flats/:id/occupancy-history', ({ req, db }) => {
  const { societyId } = adminContext(db, req)
  const flat = inScope(db.flats.find((f) => f.id === req.params.id), societyId, FLAT_NOT_FOUND)
  return db.residencies
    .filter((r) => r.flatId === flat.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((r) => ({
      membershipId: r.id, userId: r.userId, name: userName(db, r.userId) ?? '', occupancy: r.occupancy, status: r.status,
      startDate: r.startDate, endDate: r.endDate, endReason: r.endReason, createdAt: r.createdAt,
    }))
})

route('GET', '/society/flats', ({ req, db }) => {
  const user = authenticate(db, req)
  const societyId = currentSocietyId(db, user, req)
  return db.flats
    .filter((f) => f.societyId === societyId && f.status === 'ACTIVE')
    .map((f) => flatRef(db, f.id))
    .sort((a, b) => a.label.localeCompare(b.label, 'en', { numeric: true }))
})
