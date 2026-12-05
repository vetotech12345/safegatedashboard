// DEVELOPMENT ONLY. Vehicles and parking (backend V9): settings, areas, slots, availability, vehicles, allocations,
// permits, requests, sessions. Same paths, DTOs, status codes and error codes as the Spring Boot controllers, with
// the main rules of the services. Gate writes (verify / entry / exit / gate payment) are guard-only and not mocked.

import type {
  AllocationRow,
  AreaRow,
  ParkingSettingsRow,
  PermitRow,
  RequestRow,
  SessionRow,
  SlotRow,
  VehicleRow,
} from '../parkingDb'
import type {
  AllocationStatus,
  AllocationType,
  CreateAllocationRequest,
  CreateAreaRequest,
  CreateSlotRequest,
  CreateVehicleRequest,
  IssuePermitRequest,
  ParkingSettingsRequest,
  ParkingUsage,
  PermitType,
  RegistrationStatus,
  UpdateAreaRequest,
  UpdateSlotRequest,
  UpdateVehicleRequest,
  VehicleCategory,
  VehicleType,
} from '@/features/parking/types'
import { adminContext, audit, flatRef, flatResidentIds, hasPermission, inScope, notify } from '../context'
import type { MockDb, UserRow } from '../db'
import { applySort, bodyOf, fail, matchesQuery, paginate, pageParams, route, type MockRequest } from '../http'
import {
  ALL_TYPES,
  MANUAL_METHODS,
  accepts,
  allowedTypes,
  calculate,
  fits,
  isLive,
  isOverstay,
  liveAllocationOfVehicle,
  normalizeNumber,
  overlaps,
  permitNumber,
  servedBy,
  servingCategory,
  settingsOf,
  slotState,
  toAllocation,
  toArea,
  toPermit,
  toRequest,
  toSession,
  toSlot,
  toVehicle,
  validNumber,
} from '../parkingModel'
import { newId } from '../prng'
import { Validator, trimToNull } from '../validate'

const now = () => new Date().toISOString()
const actor = (u: UserRow) => u.name ?? 'Society office'
const ctx = (db: MockDb, req: MockRequest) => adminContext(db, req)
const USAGES: ParkingUsage[] = ['RESIDENT', 'VISITOR', 'PAID', 'SOCIETY', 'STAFF', 'SERVICE', 'EMERGENCY', 'COMMON', 'RESERVED']
const CATEGORIES: VehicleCategory[] = ['RESIDENT', 'VISITOR', 'PAID', 'SOCIETY', 'STAFF', 'SERVICE', 'EMERGENCY']
const CODE_RE = /^[A-Za-z0-9-]{1,20}$/

function enumValue<T extends string>(value: unknown, allowed: readonly T[], field: string, required = false): T | undefined {
  if (value === undefined || value === null || value === '') {
    if (required) throw fail.field('VALIDATION_FAILED', field, `${field} is required`)
    return undefined
  }
  if (!allowed.includes(value as T)) throw fail.field('VALIDATION_FAILED', field, `Invalid value for ${field}`)
  return value as T
}

function instant(value: unknown, field: string): string | null {
  if (value === undefined || value === null || value === '') return null
  const ms = Date.parse(String(value))
  if (Number.isNaN(ms)) throw fail.field('VALIDATION_FAILED', field, 'Invalid date-time')
  return new Date(ms).toISOString()
}

function requireFlat(db: MockDb, flatId: string, societyId: string) {
  const flat = db.flats.find((f) => f.id === flatId)
  if (!flat || flat.societyId !== societyId) throw fail.notFound('FLAT_NOT_FOUND', 'Flat not found.')
  return flat
}

const notFound = {
  area: ['PARKING_AREA_NOT_FOUND', 'Parking area not found.'] as [string, string],
  slot: ['PARKING_SLOT_NOT_FOUND', 'Parking slot not found.'] as [string, string],
  vehicle: ['VEHICLE_NOT_FOUND', 'Vehicle not found.'] as [string, string],
  allocation: ['ALLOCATION_NOT_FOUND', 'Allocation not found.'] as [string, string],
  permit: ['PERMIT_NOT_FOUND', 'Permit not found.'] as [string, string],
  request: ['PARKING_REQUEST_NOT_FOUND', 'Parking request not found.'] as [string, string],
  session: ['PARKING_SESSION_NOT_FOUND', 'Parking session not found.'] as [string, string],
}

// ================================================================ settings

function settingsResponse(db: MockDb, s: ParkingSettingsRow) {
  const slots = db.parking.slots.filter((x) => x.societyId === s.societyId)
  const inService = (x: SlotRow) => x.operationalStatus === 'ACTIVE'
  const count = (u: ParkingUsage) => slots.filter((x) => x.usage === u && inService(x)).length
  return {
    societyId: s.societyId,
    visitorParkingEnabled: s.visitorParkingEnabled,
    visitorParkingAutoApprove: s.visitorParkingAutoApprove,
    maxVisitorParkingHours: s.maxVisitorParkingHours,
    paidParkingEnabled: s.paidParkingEnabled,
    externalPaidParkingAllowed: s.externalPaidParkingAllowed,
    freeGraceMinutes: s.freeGraceMinutes,
    maxVehiclesPerFlat: s.maxVehiclesPerFlat,
    maxTemporaryPermitDays: s.maxTemporaryPermitDays,
    residentEntryRequiresPermit: s.residentEntryRequiresPermit,
    paymentRequiredBeforeExit: s.paymentRequiredBeforeExit,
    emergencyOverrideAllowed: s.emergencyOverrideAllowed,
    vehicleNumberFormat: s.vehicleNumberFormat,
    allowedVehicleTypes: [...s.allowedVehicleTypes].sort(),
    acceptedPaymentMethods: (s.acceptedPaymentMethods.length ? [...s.acceptedPaymentMethods] : [...MANUAL_METHODS]).sort(),
    currency: s.currency,
    rules: [...s.rules],
    onlinePaymentEnabled: false,
    capacity: {
      totalSlots: slots.length,
      residentSlots: count('RESIDENT'),
      visitorSlots: count('VISITOR'),
      paidSlots: count('PAID'),
      reservedSlots: count('RESERVED') + count('SOCIETY') + count('STAFF') + count('SERVICE') + count('EMERGENCY'),
      outOfServiceSlots: slots.filter((x) => !inService(x)).length,
    },
    updatedAt: s.updatedAt,
  }
}

route('GET', '/societies/:id/parking/settings', ({ req, db }) => {
  const { societyId } = adminContext(db, req, req.params.id)
  if (!db.societies.some((s) => s.id === societyId)) throw fail.notFound('SOCIETY_NOT_FOUND', 'Society not found.')
  return settingsResponse(db, settingsOf(db, societyId))
})

route('PUT', '/societies/:id/parking/settings', ({ req, db }) => {
  const { user, societyId } = adminContext(db, req, req.params.id)
  const b = bodyOf<ParkingSettingsRequest>(req)
  const v = new Validator()
  const bools = ['visitorParkingEnabled', 'visitorParkingAutoApprove', 'paidParkingEnabled', 'externalPaidParkingAllowed', 'residentEntryRequiresPermit', 'paymentRequiredBeforeExit', 'emergencyOverrideAllowed'] as const
  for (const key of bools) v.check(typeof b[key] === 'boolean', key, 'must not be null')
  const ints: [keyof ParkingSettingsRequest, number, number][] = [['maxVisitorParkingHours', 1, 168], ['freeGraceMinutes', 0, 240], ['maxVehiclesPerFlat', 1, 20], ['maxTemporaryPermitDays', 1, 365]]
  for (const [key, min, max] of ints) {
    const n = b[key]
    v.check(typeof n === 'number' && Number.isInteger(n), key, 'must not be null').check(typeof n !== 'number' || (n >= min && n <= max), key, `Must be between ${min} and ${max}`)
  }
  v.check(b.vehicleNumberFormat === 'INDIA' || b.vehicleNumberFormat === 'GENERIC', 'vehicleNumberFormat', 'must not be null')
  v.check(b.currency === undefined || b.currency === null || /^[A-Z]{3}$/.test(b.currency), 'currency', 'Use an ISO 4217 currency code such as INR')
  v.check(!b.rules || (b.rules.length <= 30 && b.rules.every((r) => typeof r === 'string' && r.trim() && r.length <= 200)), 'rules', 'Up to 30 rules of at most 200 characters')
  v.check(!b.allowedVehicleTypes || b.allowedVehicleTypes.every((t) => ALL_TYPES.includes(t)), 'allowedVehicleTypes', 'Unknown vehicle type')
  v.done()
  if (b.acceptedPaymentMethods?.some((m) => !MANUAL_METHODS.includes(m))) {
    throw fail.field('PAYMENT_METHOD_NOT_ACCEPTED', 'acceptedPaymentMethods', `Only manual methods can be accepted: [${MANUAL_METHODS.join(', ')}]`)
  }
  let row = db.parking.settings.find((s) => s.societyId === societyId)
  if (!row) {
    row = { ...settingsOf(db, societyId) }
    db.parking.settings.push(row)
  }
  Object.assign(row, {
    visitorParkingEnabled: b.visitorParkingEnabled,
    visitorParkingAutoApprove: b.visitorParkingAutoApprove,
    maxVisitorParkingHours: b.maxVisitorParkingHours,
    paidParkingEnabled: b.paidParkingEnabled,
    externalPaidParkingAllowed: b.externalPaidParkingAllowed,
    freeGraceMinutes: b.freeGraceMinutes,
    maxVehiclesPerFlat: b.maxVehiclesPerFlat,
    maxTemporaryPermitDays: b.maxTemporaryPermitDays,
    residentEntryRequiresPermit: b.residentEntryRequiresPermit,
    paymentRequiredBeforeExit: b.paymentRequiredBeforeExit,
    emergencyOverrideAllowed: b.emergencyOverrideAllowed,
    vehicleNumberFormat: b.vehicleNumberFormat,
    allowedVehicleTypes: [...new Set(b.allowedVehicleTypes ?? [])].sort(),
    updatedAt: now(),
  })
  if (b.acceptedPaymentMethods) row.acceptedPaymentMethods = [...new Set(b.acceptedPaymentMethods)].sort()
  if (b.currency) row.currency = b.currency
  if (b.rules) row.rules = [...new Set(b.rules.map((r) => r.trim()).filter(Boolean))]
  audit(db, societyId, user, 'PARKING_SETTINGS_UPDATED', 'SOCIETY', societyId, 'Parking settings updated')
  return settingsResponse(db, row)
})

// ================================================================ areas

route('GET', '/parking/areas', ({ req, db }) => {
  const { societyId } = ctx(db, req)
  const includeInactive = req.query.includeInactive === 'true'
  return db.parking.areas
    .filter((a) => a.societyId === societyId && (includeInactive || a.status === 'ACTIVE'))
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((a) => toArea(db, a))
})

route('GET', '/parking/areas/:id', ({ req, db }) => {
  const { societyId } = ctx(db, req)
  return toArea(db, inScope(db.parking.areas.find((a) => a.id === req.params.id), societyId, notFound.area))
})

function areaTaken(db: MockDb, societyId: string, code: string | null, name: string | null, exceptId?: string) {
  return db.parking.areas.some(
    (a) => a.societyId === societyId && a.id !== exceptId && ((code && a.code.toLowerCase() === code.toLowerCase()) || (name && a.name.toLowerCase() === name.toLowerCase())),
  )
}

route('POST', '/parking/areas', ({ req, db }) => {
  const { user, societyId } = ctx(db, req)
  const b = bodyOf<CreateAreaRequest>(req)
  const code = String(b.code ?? '').trim()
  const name = String(b.name ?? '').trim()
  new Validator()
    .check(CODE_RE.test(code), 'code', 'Code: 1-20 letters, digits or hyphens')
    .check(name.length > 0, 'name', 'must not be blank')
    .maxLength(name, 60, 'name')
    .maxLength(b.level ?? '', 20, 'level')
    .maxLength(b.description ?? '', 300, 'description')
    .check(USAGES.includes(b.usage as ParkingUsage), 'usage', 'must not be null')
    .check(Array.isArray(b.vehicleTypes) && b.vehicleTypes.length > 0 && b.vehicleTypes.every((t) => ALL_TYPES.includes(t)), 'vehicleTypes', 'Choose at least one vehicle type')
    .done()
  if (areaTaken(db, societyId, code, name)) throw fail.field('PARKING_AREA_TAKEN', 'code', 'An area with this code or name already exists.', 409)
  const at = now()
  const row: AreaRow = { id: newId(), societyId, code: code.toUpperCase(), name, level: trimToNull(b.level), description: trimToNull(b.description), usage: b.usage!, vehicleTypes: [...new Set(b.vehicleTypes!)].sort(), status: 'ACTIVE', createdAt: at, updatedAt: at }
  db.parking.areas.push(row)
  audit(db, societyId, user, 'PARKING_AREA_CREATED', 'PARKING_AREA', row.id, `Parking area ${row.code} created`)
  return { status: 201, data: toArea(db, row) }
})

route('PATCH', '/parking/areas/:id', ({ req, db }) => {
  const { user, societyId } = ctx(db, req)
  const area = inScope(db.parking.areas.find((a) => a.id === req.params.id), societyId, notFound.area)
  const b = bodyOf<UpdateAreaRequest>(req)
  new Validator()
    .check(b.name === undefined || (typeof b.name === 'string' && b.name.trim().length >= 1 && b.name.length <= 60), 'name', 'Name: 1-60 characters')
    .maxLength(b.level ?? '', 20, 'level')
    .maxLength(b.description ?? '', 300, 'description')
    .check(b.usage === undefined || USAGES.includes(b.usage), 'usage', 'Invalid usage')
    .check(b.vehicleTypes === undefined || (b.vehicleTypes.length > 0 && b.vehicleTypes.every((t) => ALL_TYPES.includes(t))), 'vehicleTypes', 'Choose at least one vehicle type')
    .check(b.status === undefined || b.status === 'ACTIVE' || b.status === 'INACTIVE', 'status', 'Invalid status')
    .done()
  if (b.name && areaTaken(db, societyId, null, b.name.trim(), area.id)) throw fail.field('PARKING_AREA_TAKEN', 'name', 'An area with this name already exists.', 409)
  if (b.vehicleTypes) {
    const blocked = db.parking.slots.find((s) => s.areaId === area.id && !b.vehicleTypes!.includes(s.vehicleType))
    if (blocked) throw fail.field('SLOT_NOT_SUITABLE', 'vehicleTypes', `Slot ${blocked.number} is a ${blocked.vehicleType.toLowerCase()} slot; keep that type or change the slot first.`, 409)
  }
  if (b.name !== undefined) area.name = b.name.trim()
  if (b.level !== undefined) area.level = trimToNull(b.level)
  if (b.description !== undefined) area.description = trimToNull(b.description)
  if (b.usage) area.usage = b.usage
  if (b.vehicleTypes) area.vehicleTypes = [...new Set(b.vehicleTypes)].sort()
  if (b.status) area.status = b.status
  area.updatedAt = now()
  audit(db, societyId, user, b.status ? `PARKING_AREA_${b.status === 'ACTIVE' ? 'ACTIVATED' : 'DEACTIVATED'}` : 'PARKING_AREA_UPDATED', 'PARKING_AREA', area.id, `Parking area ${area.code} updated`)
  return toArea(db, area)
})

// ================================================================ slots

route('GET', '/parking/slots', ({ req, db }) => {
  const { societyId } = ctx(db, req)
  const q = req.query
  const usage = enumValue(q.usage, USAGES, 'usage')
  const vehicleType = enumValue(q.vehicleType, ALL_TYPES, 'vehicleType')
  const op = enumValue(q.operationalStatus, ['ACTIVE', 'OUT_OF_SERVICE'] as const, 'operationalStatus')
  const page = Math.max(0, Number(q.page ?? 0) || 0)
  const size = Math.min(500, Math.max(1, Number(q.size ?? (q.areaId ? 500 : 20)) || 20))
  const needle = q.q ? normalizeNumber(q.q) : ''
  const items = db.parking.slots
    .filter((s) => s.societyId === societyId)
    .filter((s) => !q.areaId || s.areaId === q.areaId)
    .filter((s) => !usage || s.usage === usage)
    .filter((s) => !op || s.operationalStatus === op)
    .filter((s) => !vehicleType || accepts(s.vehicleType).includes(vehicleType))
    .filter((s) => !needle || normalizeNumber(s.number).includes(needle))
    .sort((a, b) => a.number.localeCompare(b.number, 'en', { numeric: true }))
  const nowMs = Date.now()
  const pageData = paginate(items, page, size)
  return { ...pageData, content: pageData.content.map((s) => toSlot(db, s, nowMs)) }
})

route('GET', '/parking/slots/:id', ({ req, db }) => {
  const { societyId } = ctx(db, req)
  return toSlot(db, inScope(db.parking.slots.find((s) => s.id === req.params.id), societyId, notFound.slot))
})

function slotTaken(db: MockDb, areaId: string, number: string, exceptId?: string) {
  return db.parking.slots.some((s) => s.areaId === areaId && s.id !== exceptId && s.number.toLowerCase() === number.toLowerCase())
}

function requireAreaAllows(area: AreaRow, type: VehicleType) {
  if (!area.vehicleTypes.includes(type)) throw fail.field('SLOT_NOT_SUITABLE', 'vehicleType', `Area ${area.code} does not allow ${type.toLowerCase()} slots.`, 409)
  if (area.status !== 'ACTIVE') throw fail.conflict('PARKING_AREA_INACTIVE', 'This parking area is inactive.')
}

function newSlot(area: AreaRow, number: string, vehicleType: VehicleType, usage: ParkingUsage | undefined, notes: string | null): SlotRow {
  const at = now()
  return { id: newId(), societyId: area.societyId, areaId: area.id, number, vehicleType, usage: usage ?? area.usage, operationalStatus: 'ACTIVE', outOfServiceReason: null, notes, createdAt: at, updatedAt: at }
}

route('POST', '/parking/slots', ({ req, db }) => {
  const { user, societyId } = ctx(db, req)
  const b = bodyOf<CreateSlotRequest>(req)
  const number = String(b.number ?? '').trim()
  new Validator()
    .required(b.areaId, 'areaId', 'must not be null')
    .check(CODE_RE.test(number), 'number', 'Slot number: 1-20 letters, digits or hyphens')
    .check(ALL_TYPES.includes(b.vehicleType as VehicleType), 'vehicleType', 'must not be null')
    .check(!b.usage || USAGES.includes(b.usage), 'usage', 'Invalid usage')
    .maxLength(b.notes ?? '', 200, 'notes')
    .done()
  const area = inScope(db.parking.areas.find((a) => a.id === b.areaId), societyId, notFound.area)
  requireAreaAllows(area, b.vehicleType!)
  if (slotTaken(db, area.id, number)) throw fail.field('PARKING_SLOT_TAKEN', 'number', `Slot ${number} already exists in this area.`, 409)
  const slot = newSlot(area, number.toUpperCase(), b.vehicleType!, b.usage ?? undefined, trimToNull(b.notes))
  db.parking.slots.push(slot)
  audit(db, societyId, user, 'PARKING_SLOT_CREATED', 'PARKING_SLOT', slot.id, `Slot ${slot.number} created in ${area.code}`)
  return { status: 201, data: toSlot(db, slot) }
})

route('POST', '/parking/slots/bulk', ({ req, db }) => {
  const { user, societyId } = ctx(db, req)
  const b = bodyOf<{ areaId: string; prefix: string; from: number; to: number; padding?: number | null; vehicleType: VehicleType; usage?: ParkingUsage | null }>(req)
  const from = Number(b.from)
  const to = Number(b.to)
  const padding = b.padding ?? 1
  new Validator()
    .required(b.areaId, 'areaId', 'must not be null')
    .check(typeof b.prefix === 'string' && /^[A-Za-z0-9-]{0,10}$/.test(b.prefix), 'prefix', 'Prefix: up to 10 letters, digits or hyphens')
    .check(Number.isInteger(from) && from >= 0 && from <= 9999, 'from', 'Must be between 0 and 9999')
    .check(Number.isInteger(to) && to >= 0 && to <= 9999, 'to', 'Must be between 0 and 9999')
    .check(!(to < from), 'to', 'Must not be lower than the first number')
    .check(to - from < 500, 'to', 'Create at most 500 slots at a time')
    .check(Number.isInteger(padding) && padding >= 1 && padding <= 4, 'padding', 'Must be between 1 and 4')
    .check(ALL_TYPES.includes(b.vehicleType!), 'vehicleType', 'must not be null')
    .done()
  const area = inScope(db.parking.areas.find((a) => a.id === b.areaId), societyId, notFound.area)
  requireAreaAllows(area, b.vehicleType!)
  const numbers = Array.from({ length: to - from + 1 }, (_, i) => `${b.prefix}${String(from + i).padStart(padding, '0')}`.toUpperCase())
  const taken = numbers.find((n) => slotTaken(db, area.id, n) || !CODE_RE.test(n))
  if (taken) throw fail.field('PARKING_SLOT_TAKEN', 'from', `Slot ${taken} already exists in this area.`, 409)
  const created = numbers.map((n) => newSlot(area, n, b.vehicleType!, b.usage ?? undefined, null))
  db.parking.slots.push(...created)
  audit(db, societyId, user, 'PARKING_SLOTS_CREATED', 'PARKING_AREA', area.id, `${created.length} slots created in ${area.code}`)
  return { status: 201, data: created.map((s) => toSlot(db, s)) }
})

route('PATCH', '/parking/slots/:id', ({ req, db }) => {
  const { user, societyId } = ctx(db, req)
  const slot = inScope(db.parking.slots.find((s) => s.id === req.params.id), societyId, notFound.slot)
  const area = db.parking.areas.find((a) => a.id === slot.areaId)!
  const b = bodyOf<UpdateSlotRequest>(req)
  new Validator()
    .check(b.number === undefined || CODE_RE.test(String(b.number)), 'number', 'Slot number: 1-20 letters, digits or hyphens')
    .check(b.vehicleType === undefined || ALL_TYPES.includes(b.vehicleType), 'vehicleType', 'Invalid vehicle type')
    .check(b.usage === undefined || USAGES.includes(b.usage), 'usage', 'Invalid usage')
    .check(b.operationalStatus === undefined || b.operationalStatus === 'ACTIVE' || b.operationalStatus === 'OUT_OF_SERVICE', 'operationalStatus', 'Invalid status')
    .maxLength(b.outOfServiceReason ?? '', 200, 'outOfServiceReason')
    .maxLength(b.notes ?? '', 200, 'notes')
    .done()
  if (b.number && slotTaken(db, area.id, b.number, slot.id)) throw fail.field('PARKING_SLOT_TAKEN', 'number', `Slot ${b.number} already exists in this area.`, 409)
  if (b.vehicleType && b.vehicleType !== slot.vehicleType) {
    if (!area.vehicleTypes.includes(b.vehicleType)) throw fail.field('SLOT_NOT_SUITABLE', 'vehicleType', `Area ${area.code} does not allow ${b.vehicleType.toLowerCase()} slots.`, 409)
    const st = slotState(db, slot)
    if (st.occupied) throw fail.conflict('SLOT_OCCUPIED', `Slot ${slot.number} is occupied right now.`)
  }
  const changes: string[] = []
  if (b.number) slot.number = b.number.toUpperCase()
  if (b.vehicleType) slot.vehicleType = b.vehicleType
  if (b.usage && b.usage !== slot.usage) {
    slot.usage = b.usage
    changes.push(b.usage === 'RESERVED' ? 'reserved' : `usage ${b.usage}`)
  }
  if (b.operationalStatus && b.operationalStatus !== slot.operationalStatus) {
    slot.operationalStatus = b.operationalStatus
    slot.outOfServiceReason = b.operationalStatus === 'OUT_OF_SERVICE' ? trimToNull(b.outOfServiceReason) : null
    changes.push(b.operationalStatus === 'OUT_OF_SERVICE' ? 'taken out of service' : 'back in service')
  } else if (b.outOfServiceReason !== undefined && slot.operationalStatus === 'OUT_OF_SERVICE') {
    slot.outOfServiceReason = trimToNull(b.outOfServiceReason)
  }
  if (b.notes !== undefined) slot.notes = trimToNull(b.notes)
  slot.updatedAt = now()
  audit(db, societyId, user, 'PARKING_SLOT_UPDATED', 'PARKING_SLOT', slot.id, `Slot ${slot.number} ${changes.join(', ') || 'updated'}`)
  return toSlot(db, slot)
})

/** Slots that can take a new allocation for [from, until): suitable, in service, no overlapping live allocation. */
function freeSlots(db: MockDb, societyId: string, usages: ParkingUsage[], vehicleType: VehicleType | null, from: string, until: string | null) {
  const nowMs = Date.now()
  const startsNow = Date.parse(from) <= nowMs
  return db.parking.slots.filter((slot) => {
    if (slot.societyId !== societyId || !usages.includes(slot.usage) || slot.operationalStatus !== 'ACTIVE') return false
    if (vehicleType && !fits(vehicleType, slot.vehicleType)) return false
    const area = db.parking.areas.find((a) => a.id === slot.areaId)
    if (!area || area.status !== 'ACTIVE') return false
    if (db.parking.allocations.some((a) => a.slotId === slot.id && isLive(a) && overlaps(a.validFrom, a.validUntil, from, until))) return false
    if (startsNow && db.parking.sessions.some((s) => s.slotId === slot.id && s.status === 'ACTIVE')) return false
    return true
  })
}

route('GET', '/parking/availability', ({ req, db }) => {
  const { societyId } = ctx(db, req)
  const usage = enumValue(req.query.usage, USAGES, 'usage') ?? 'VISITOR'
  const vehicleType = enumValue(req.query.vehicleType, ALL_TYPES, 'vehicleType') ?? 'CAR'
  const from = instant(req.query.from, 'from') ?? now()
  const until = instant(req.query.until, 'until') ?? new Date(Date.parse(from) + 4 * 3_600_000).toISOString()
  if (Date.parse(until) <= Date.parse(from)) throw fail.field('INVALID_PARKING_WINDOW', 'until', 'The end must be after the start.')
  if (Date.parse(until) - Date.parse(from) > 31 * 86_400_000) throw fail.field('INVALID_PARKING_WINDOW', 'until', 'The window can be at most 31 days.')
  const usages = servedBy(usage)
  const candidates = db.parking.slots.filter((s) => s.societyId === societyId && usages.includes(s.usage) && fits(vehicleType, s.vehicleType))
  const free = freeSlots(db, societyId, usages, vehicleType, from, until)
  const areaIds = [...new Set(candidates.map((s) => s.areaId))]
  const settings = settingsOf(db, societyId)
  return {
    usage,
    vehicleType,
    from,
    until,
    availableSlots: free.length,
    totalSlots: candidates.length,
    areas: areaIds.map((id) => {
      const area = db.parking.areas.find((a) => a.id === id)!
      return { area: { id, name: area.name, level: area.level }, available: free.filter((s) => s.areaId === id).length, total: candidates.filter((s) => s.areaId === id).length }
    }),
    nextAvailableAt: null,
    paidAlternativeAvailable: usage === 'VISITOR' && settings.paidParkingEnabled && freeSlots(db, societyId, servedBy('PAID'), vehicleType, from, until).length > 0,
  }
})

// ================================================================ vehicles

const VEHICLE_SORT = ['registrationNumber', 'createdAt', 'updatedAt', 'registrationStatus']

function vehicleSearch(db: MockDb, societyId: string, q: string, category?: VehicleCategory) {
  const needle = normalizeNumber(q)
  if (needle.length < 2 || needle.length > 13) throw fail.field('VALIDATION_FAILED', 'q', 'Enter 2-13 letters or digits of the vehicle number.')
  const results = db.parking.vehicles
    .filter((v) => v.societyId === societyId && v.active && (!category || v.category === category) && v.registrationNumber.includes(needle))
    .slice(0, 20)
    .map((v) => {
      const allocation = liveAllocationOfVehicle(db, v.id)
      const session = db.parking.sessions.find((s) => s.vehicleId === v.id && s.status === 'ACTIVE')
      const flat = v.flatId ? flatRef(db, v.flatId) : null
      const vv = toVehicle(db, v)
      return {
        vehicleNumber: v.registrationNumber,
        vehicleType: v.vehicleType,
        category: v.category,
        make: v.make,
        model: v.model,
        color: v.color,
        ownerLabel: v.category === 'RESIDENT' && flat ? `Resident · ${flat.label}` : `${v.category.charAt(0)}${v.category.slice(1).toLowerCase()} vehicle`,
        flat,
        slot: allocation ? vv.assignedSlot : null,
        permit: vv.activePermit,
        registrationStatus: v.registrationStatus,
        insideNow: !!session,
        activeSessionId: session?.id ?? null,
        vehicleId: v.id,
      }
    })
  return results
}

for (const path of ['/vehicles/search', '/parking/vehicles/search']) {
  route('GET', path, ({ req, db }) => {
    const { societyId } = ctx(db, req)
    return vehicleSearch(db, societyId, req.query.q ?? '', enumValue(req.query.category, CATEGORIES, 'category'))
  })
}

route('GET', '/vehicles', ({ req, db }) => {
  const { societyId } = ctx(db, req)
  const q = req.query
  const category = enumValue(q.category, CATEGORIES, 'category')
  const status = enumValue(q.status, ['NOT_SUBMITTED', 'PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED'] as RegistrationStatus[], 'status')
  const [sortField] = (q.sort ?? '').split(',')
  if (sortField && !VEHICLE_SORT.includes(sortField)) throw fail.field('VALIDATION_FAILED', 'sort', `Sorting by '${sortField}' is not supported. Allowed: [${VEHICLE_SORT.join(', ')}]`)
  const needle = q.q ? normalizeNumber(q.q) : ''
  const items = db.parking.vehicles
    .filter((v) => v.societyId === societyId)
    .filter((v) => !category || v.category === category)
    .filter((v) => !status || v.registrationStatus === status)
    .filter((v) => !q.flatId || v.flatId === q.flatId)
    .filter((v) => q.active === undefined || String(v.active) === q.active)
    .filter((v) => !q.q || (needle && v.registrationNumber.includes(needle)) || matchesQuery(q.q, v.make, v.model, v.ownerName, v.flatId ? flatRef(db, v.flatId).label : null))
  const sorted = applySort(items, q.sort, VEHICLE_SORT, (a, b) => b.createdAt.localeCompare(a.createdAt))
  const { page, size } = pageParams(req)
  const pageData = paginate(sorted, page, size)
  return { ...pageData, content: pageData.content.map((v) => toVehicle(db, v)) }
})

route('GET', '/vehicles/:id', ({ req, db }) => {
  const { societyId } = ctx(db, req)
  return toVehicle(db, inScope(db.parking.vehicles.find((v) => v.id === req.params.id), societyId, notFound.vehicle))
})

function checkNumber(db: MockDb, societyId: string, raw: unknown, format: 'INDIA' | 'GENERIC', exceptId?: string) {
  const number = normalizeNumber(raw)
  if (!number) throw fail.field('VALIDATION_FAILED', 'registrationNumber', 'Enter the vehicle number')
  if (!validNumber(number, format)) {
    throw fail.field('INVALID_VEHICLE_NUMBER', 'registrationNumber', format === 'INDIA' ? 'Enter a valid Indian vehicle number, e.g. MH 12 AB 1234.' : 'Use 4-13 letters or digits.')
  }
  if (db.parking.vehicles.some((v) => v.societyId === societyId && v.active && v.id !== exceptId && v.registrationNumber === number)) {
    throw fail.field('VEHICLE_ALREADY_REGISTERED', 'registrationNumber', 'This vehicle number is already registered in the society.', 409)
  }
  return number
}

route('POST', '/vehicles', ({ req, db }) => {
  const { user, societyId } = ctx(db, req)
  const b = bodyOf<CreateVehicleRequest>(req)
  const settings = settingsOf(db, societyId)
  const category = enumValue(b.category, CATEGORIES, 'category') ?? 'RESIDENT'
  new Validator()
    .required(b.registrationNumber, 'registrationNumber', 'Enter the vehicle number')
    .maxLength(b.registrationNumber ?? '', 20, 'registrationNumber')
    .check(ALL_TYPES.includes(b.vehicleType as VehicleType), 'vehicleType', 'vehicleType is required')
    .maxLength(b.make ?? '', 40, 'make')
    .maxLength(b.model ?? '', 40, 'model')
    .maxLength(b.color ?? '', 30, 'color')
    .maxLength(b.ownerName ?? '', 80, 'ownerName')
    .check(category !== 'RESIDENT' || !!b.flatId, 'flatId', 'Resident vehicles belong to a flat.')
    .done()
  if (!allowedTypes(settings).includes(b.vehicleType!)) throw fail.field('VEHICLE_TYPE_NOT_ALLOWED', 'vehicleType', 'This vehicle type is not allowed in the society.')
  if (b.flatId) requireFlat(db, b.flatId, societyId)
  const format = b.numberFormat ?? settings.vehicleNumberFormat
  const number = checkNumber(db, societyId, b.registrationNumber, format)
  if (category === 'RESIDENT' && db.parking.vehicles.filter((v) => v.flatId === b.flatId && v.active && v.category === 'RESIDENT').length >= settings.maxVehiclesPerFlat) {
    throw fail.field('VEHICLE_LIMIT_REACHED', 'flatId', `A flat can register at most ${settings.maxVehiclesPerFlat} vehicles.`, 422)
  }
  const at = now()
  // VehicleService.create: registrations by staff who may not approve vehicles wait for an approver.
  const approver = hasPermission(db, user, societyId, 'VEHICLE_APPROVE')
  const row: VehicleRow = {
    id: newId(), societyId, registrationNumber: number, vehicleType: b.vehicleType!, make: trimToNull(b.make), model: trimToNull(b.model), color: trimToNull(b.color), category,
    flatId: b.flatId ?? null, ownerName: trimToNull(b.ownerName), active: true, numberFormat: b.numberFormat ?? null, registrationStatus: approver ? 'APPROVED' : 'PENDING',
    submittedAt: at, reviewedAt: approver ? at : null, reviewedBy: approver ? actor(user) : null, remarks: null, createdAt: at, updatedAt: at,
  }
  db.parking.vehicles.push(row)
  audit(db, societyId, user, 'VEHICLE_REGISTERED', 'VEHICLE', row.id, `Vehicle ${number} registered (${category})`)
  return { status: 201, data: toVehicle(db, row) }
})

/** Sets the status of the vehicle's live allocations and open permits (suspend / reinstate / end). */
function cascadeVehicle(db: MockDb, vehicleId: string, from: AllocationStatus[], to: AllocationStatus, reason: string | null) {
  for (const a of db.parking.allocations.filter((x) => x.vehicleId === vehicleId && from.includes(x.status))) {
    a.status = to
    if (to === 'REVOKED') {
      a.endReason = reason
      a.validUntil = a.validUntil && Date.parse(a.validUntil) < Date.now() ? a.validUntil : now()
    }
  }
  const permitFrom = from.map((s) => (s === 'PENDING' ? 'PENDING_PAYMENT' : s)) as PermitRow['status'][]
  for (const p of db.parking.permits.filter((x) => x.vehicleId === vehicleId && permitFrom.includes(x.status))) {
    p.status = to === 'PENDING' ? 'PENDING_PAYMENT' : (to as PermitRow['status'])
    if (to === 'REVOKED') Object.assign(p, { revokedAt: now(), revokeReason: reason })
  }
}

route('PATCH', '/vehicles/:id', ({ req, db }) => {
  const { user, societyId } = ctx(db, req)
  const v = inScope(db.parking.vehicles.find((x) => x.id === req.params.id), societyId, notFound.vehicle)
  const b = bodyOf<UpdateVehicleRequest>(req)
  const settings = settingsOf(db, societyId)
  new Validator()
    .maxLength(b.registrationNumber ?? '', 20, 'registrationNumber')
    .check(b.vehicleType === undefined || ALL_TYPES.includes(b.vehicleType), 'vehicleType', 'Invalid vehicle type')
    .maxLength(b.make ?? '', 40, 'make')
    .maxLength(b.model ?? '', 40, 'model')
    .maxLength(b.color ?? '', 30, 'color')
    .maxLength(b.ownerName ?? '', 80, 'ownerName')
    .done()
  if (b.vehicleType && b.vehicleType !== v.vehicleType && !allowedTypes(settings).includes(b.vehicleType)) throw fail.field('VEHICLE_TYPE_NOT_ALLOWED', 'vehicleType', 'This vehicle type is not allowed in the society.')
  // VehicleService.update: without VEHICLE_APPROVE a new number or type, or a reactivation, needs approval again.
  const approver = hasPermission(db, user, societyId, 'VEHICLE_APPROVE')
  let identityChanged = !!b.vehicleType && b.vehicleType !== v.vehicleType
  if (b.registrationNumber !== undefined && normalizeNumber(b.registrationNumber) !== v.registrationNumber) {
    v.registrationNumber = checkNumber(db, societyId, b.registrationNumber, b.numberFormat ?? v.numberFormat ?? settings.vehicleNumberFormat, v.id)
    identityChanged = true
  }
  const reactivated = b.active === true && !v.active
  if (b.active === false && v.active) {
    if (db.parking.sessions.some((s) => s.vehicleId === v.id && s.status === 'ACTIVE')) {
      throw fail.conflict('VEHICLE_INSIDE', 'The vehicle is inside the premises. Deactivate it after it has left.')
    }
    cascadeVehicle(db, v.id, ['ACTIVE', 'PENDING', 'SUSPENDED'], 'REVOKED', 'Vehicle deactivated')
  }
  if (b.active === true && !v.active) checkNumber(db, societyId, v.registrationNumber, v.numberFormat ?? settings.vehicleNumberFormat, v.id)
  if (b.vehicleType) v.vehicleType = b.vehicleType
  if (b.make !== undefined) v.make = trimToNull(b.make)
  if (b.model !== undefined) v.model = trimToNull(b.model)
  if (b.color !== undefined) v.color = trimToNull(b.color)
  if (b.ownerName !== undefined) v.ownerName = trimToNull(b.ownerName)
  if (b.numberFormat !== undefined) v.numberFormat = b.numberFormat ?? null
  if (b.active !== undefined) v.active = b.active
  if (!approver && (reactivated || (identityChanged && v.registrationStatus === 'APPROVED'))) {
    if (identityChanged && v.registrationStatus === 'APPROVED') cascadeVehicle(db, v.id, ['ACTIVE'], 'SUSPENDED', 'Waiting for approval of the changed vehicle')
    Object.assign(v, { registrationStatus: 'PENDING', submittedAt: now(), reviewedAt: null, reviewedBy: null, remarks: null })
  }
  v.updatedAt = now()
  audit(db, societyId, user, b.active === false ? 'VEHICLE_DEACTIVATED' : 'VEHICLE_UPDATED', 'VEHICLE', v.id, `Vehicle ${v.registrationNumber} updated`)
  return toVehicle(db, v)
})

function review(db: MockDb, req: MockRequest, decide: (v: VehicleRow, remarks: string | null, user: UserRow, societyId: string) => void) {
  const { user, societyId } = ctx(db, req)
  const v = inScope(db.parking.vehicles.find((x) => x.id === req.params.id), societyId, notFound.vehicle)
  const remarks = trimToNull(bodyOf<{ remarks?: string }>(req).remarks)
  new Validator().maxLength(remarks ?? '', 200, 'remarks').done()
  if (!v.active) throw fail.conflict('VEHICLE_INACTIVE', 'This vehicle is no longer active.')
  decide(v, remarks, user, societyId)
  Object.assign(v, { reviewedAt: now(), reviewedBy: actor(user), remarks, updatedAt: now() })
  return toVehicle(db, v)
}

route('POST', '/vehicles/:id/approve', ({ req, db }) =>
  review(db, req, (v, _remarks, user, societyId) => {
    if (!['PENDING', 'REJECTED', 'SUSPENDED'].includes(v.registrationStatus)) throw fail.conflict('VEHICLE_NOT_PENDING', 'Only pending, rejected or suspended vehicles can be approved.')
    if (v.registrationStatus === 'SUSPENDED') cascadeVehicle(db, v.id, ['SUSPENDED'], 'ACTIVE', null)
    v.registrationStatus = 'APPROVED'
    audit(db, societyId, user, 'VEHICLE_APPROVED', 'VEHICLE', v.id, `Vehicle ${v.registrationNumber} approved`)
    if (v.flatId) notify(db, flatResidentIds(db, [v.flatId]), 'PARKING_UPDATE', 'Vehicle approved', `${v.registrationNumber} has been approved by the society office.`, 'VEHICLE', v.id)
  }),
)

route('POST', '/vehicles/:id/reject', ({ req, db }) =>
  review(db, req, (v, remarks, user, societyId) => {
    if (!remarks) throw fail.field('VALIDATION_FAILED', 'remarks', 'Remarks are required')
    if (v.registrationStatus !== 'PENDING') throw fail.conflict('VEHICLE_NOT_PENDING', 'Only pending vehicles can be rejected.')
    v.registrationStatus = 'REJECTED'
    audit(db, societyId, user, 'VEHICLE_REJECTED', 'VEHICLE', v.id, `Vehicle ${v.registrationNumber} rejected`)
    if (v.flatId) notify(db, flatResidentIds(db, [v.flatId]), 'PARKING_UPDATE', 'Vehicle rejected', `${v.registrationNumber} was not approved. See the remarks in the app.`, 'VEHICLE', v.id)
  }),
)

route('POST', '/vehicles/:id/suspend', ({ req, db }) =>
  review(db, req, (v, remarks, user, societyId) => {
    if (!remarks) throw fail.field('VALIDATION_FAILED', 'remarks', 'Remarks are required')
    if (v.registrationStatus !== 'APPROVED') throw fail.conflict('VEHICLE_NOT_APPROVED', 'Only approved vehicles can be suspended.')
    v.registrationStatus = 'SUSPENDED'
    cascadeVehicle(db, v.id, ['ACTIVE'], 'SUSPENDED', remarks)
    audit(db, societyId, user, 'VEHICLE_SUSPENDED', 'VEHICLE', v.id, `Vehicle ${v.registrationNumber} suspended`)
    if (v.flatId) notify(db, flatResidentIds(db, [v.flatId]), 'PARKING_UPDATE', 'Vehicle suspended', `${v.registrationNumber} has been suspended by the society office.`, 'VEHICLE', v.id)
  }),
)

// ================================================================ allocations

const ALLOCATION_TYPES: AllocationType[] = ['PERMANENT', 'TEMPORARY', 'VISITOR', 'PAID', 'SOCIETY']

/** ParkingAllocationService.usagesFor */
function usagesForAllocation(type: AllocationType, vehicle: VehicleRow | undefined): ParkingUsage[] {
  switch (type) {
    case 'PERMANENT':
    case 'TEMPORARY':
      return servingCategory('RESIDENT')
    case 'VISITOR':
      return servingCategory('VISITOR')
    case 'PAID':
      return ['PAID', 'COMMON', 'RESIDENT']
    case 'SOCIETY':
      return vehicle && vehicle.category !== 'RESIDENT' ? servingCategory(vehicle.category) : ['SOCIETY', 'STAFF', 'SERVICE', 'EMERGENCY', 'RESERVED']
  }
}

/** ParkingAllocationService.permitTypeFor */
function permitTypeFor(type: AllocationType, vehicle: VehicleRow | undefined): PermitType {
  switch (type) {
    case 'PERMANENT':
      return 'RESIDENT'
    case 'TEMPORARY':
      return 'TEMPORARY'
    case 'VISITOR':
      return 'VISITOR'
    case 'PAID':
      return 'PAID_MONTHLY'
    case 'SOCIETY':
      return vehicle?.category === 'STAFF' ? 'STAFF' : vehicle?.category === 'SERVICE' ? 'SERVICE' : vehicle?.category === 'EMERGENCY' ? 'EMERGENCY' : 'SOCIETY'
  }
}

function requireApprovedVehicle(db: MockDb, vehicleId: string, societyId: string) {
  const v = inScope(db.parking.vehicles.find((x) => x.id === vehicleId), societyId, notFound.vehicle)
  if (!v.active) throw fail.conflict('VEHICLE_INACTIVE', 'This vehicle is no longer active.')
  if (v.registrationStatus !== 'APPROVED') throw fail.conflict('VEHICLE_NOT_APPROVED', 'The vehicle must be approved first.')
  return v
}

/** inventory.requireSuitable */
function requireSuitable(db: MockDb, slot: SlotRow, usages: ParkingUsage[] | null, vehicleType: VehicleType | null) {
  const area = db.parking.areas.find((a) => a.id === slot.areaId)
  if (slot.operationalStatus !== 'ACTIVE') throw fail.conflict('SLOT_OUT_OF_SERVICE', `Slot ${slot.number} is out of service.`)
  if (!area || area.status !== 'ACTIVE') throw fail.conflict('PARKING_AREA_INACTIVE', 'This parking area is inactive.')
  if (vehicleType && !fits(vehicleType, slot.vehicleType)) throw fail.conflict('SLOT_NOT_SUITABLE', `Slot ${slot.number} is for ${slot.vehicleType.toLowerCase()}s.`)
  if (usages && !usages.includes(slot.usage)) throw fail.conflict('SLOT_NOT_SUITABLE', `Slot ${slot.number} is a ${slot.usage.toLowerCase()} slot.`)
}

function requireNoOverlap(db: MockDb, slotId: string, from: string, until: string | null, exceptId?: string) {
  if (db.parking.allocations.some((a) => a.slotId === slotId && a.id !== exceptId && isLive(a) && overlaps(a.validFrom, a.validUntil, from, until))) {
    throw fail.conflict('ALLOCATION_CONFLICT', 'This slot is already allocated for an overlapping period.')
  }
}

function requireVehicleFree(db: MockDb, vehicleId: string, from: string, until: string | null, exceptId?: string) {
  if (db.parking.allocations.some((a) => a.vehicleId === vehicleId && a.id !== exceptId && isLive(a) && overlaps(a.validFrom, a.validUntil, from, until))) {
    throw fail.conflict('ALLOCATION_CONFLICT', 'This vehicle already has a slot for an overlapping period.')
  }
}

function holderName(db: MockDb, vehicle: VehicleRow | undefined, flatId: string | null) {
  if (vehicle?.ownerName) return vehicle.ownerName
  if (!flatId) return null
  const r = db.residencies.find((x) => x.flatId === flatId && x.status === 'ACTIVE' && x.primary) ?? db.residencies.find((x) => x.flatId === flatId && x.status === 'ACTIVE')
  return r ? (db.users.find((u) => u.id === r.userId)?.name ?? null) : null
}

function allocate(db: MockDb, a: Omit<AllocationRow, 'id' | 'createdAt' | 'endReason'>): AllocationRow {
  const row: AllocationRow = { id: newId(), createdAt: now(), endReason: null, ...a }
  db.parking.allocations.push(row)
  return row
}

function issue(db: MockDb, p: Omit<PermitRow, 'id' | 'permitNumber' | 'revokedAt' | 'revokeReason'>): PermitRow {
  const row: PermitRow = { id: newId(), permitNumber: permitNumber(db, p.societyId, p.type), revokedAt: null, revokeReason: null, ...p }
  db.parking.permits.push(row)
  return row
}

function endAllocation(db: MockDb, a: AllocationRow, status: 'REVOKED' | 'EXPIRED', reason: string) {
  a.status = status
  a.endReason = reason
  if (!a.validUntil || Date.parse(a.validUntil) > Date.now()) a.validUntil = now()
  for (const p of db.parking.permits.filter((x) => x.allocationId === a.id && ['ACTIVE', 'PENDING_PAYMENT', 'SUSPENDED'].includes(x.status))) {
    Object.assign(p, { status, revokedAt: status === 'REVOKED' ? now() : null, revokeReason: status === 'REVOKED' ? reason : null })
    if (!p.validUntil || Date.parse(p.validUntil) > Date.now()) p.validUntil = now()
  }
}

route('GET', '/parking/allocations', ({ req, db }) => {
  const { societyId } = ctx(db, req)
  const q = req.query
  const status = enumValue(q.status, ['ACTIVE', 'PENDING', 'SUSPENDED', 'EXPIRED', 'REVOKED'] as AllocationStatus[], 'status')
  const type = enumValue(q.type, ALLOCATION_TYPES, 'type')
  const items = db.parking.allocations
    .filter((a) => a.societyId === societyId)
    .filter((a) => !status || a.status === status)
    .filter((a) => !type || a.allocationType === type)
    .filter((a) => !q.flatId || a.flatId === q.flatId)
    .filter((a) => !q.slotId || a.slotId === q.slotId)
    .filter((a) => !q.vehicleId || a.vehicleId === q.vehicleId)
    .sort((a, b) => b.validFrom.localeCompare(a.validFrom))
  const { page, size } = pageParams(req)
  const pageData = paginate(items, page, size)
  return { ...pageData, content: pageData.content.map((a) => toAllocation(db, a)) }
})

route('GET', '/parking/allocations/:id', ({ req, db }) => {
  const { societyId } = ctx(db, req)
  return toAllocation(db, inScope(db.parking.allocations.find((a) => a.id === req.params.id), societyId, notFound.allocation))
})

route('POST', '/parking/allocations', ({ req, db }) => {
  const { user, societyId } = ctx(db, req)
  const b = bodyOf<CreateAllocationRequest>(req)
  new Validator()
    .required(b.slotId, 'slotId', 'must not be null')
    .check(ALLOCATION_TYPES.includes(b.allocationType as AllocationType), 'allocationType', 'must not be null')
    .maxLength(b.notes ?? '', 300, 'notes')
    .done()
  const from = instant(b.validFrom, 'validFrom') ?? now()
  const until = instant(b.validUntil, 'validUntil')
  if (until && Date.parse(until) <= Date.parse(from)) throw fail.field('INVALID_PARKING_WINDOW', 'validUntil', 'The end must be after the start.')
  const vehicle = b.vehicleId ? requireApprovedVehicle(db, b.vehicleId, societyId) : undefined
  const flatId = b.flatId ?? vehicle?.flatId ?? null
  const type = b.allocationType!
  if ((type === 'PERMANENT' || type === 'TEMPORARY') && !flatId) throw fail.field('VALIDATION_FAILED', 'flatId', 'Resident allocations belong to a flat.')
  if (type === 'TEMPORARY' && !until) throw fail.field('VALIDATION_FAILED', 'validUntil', 'Temporary allocations need an end date.')
  if (flatId) requireFlat(db, flatId, societyId)
  if (vehicle && flatId && vehicle.flatId && vehicle.flatId !== flatId) throw fail.field('VALIDATION_FAILED', 'vehicleId', 'This vehicle belongs to another flat.')
  const slot = inScope(db.parking.slots.find((s) => s.id === b.slotId), societyId, notFound.slot)
  requireSuitable(db, slot, usagesForAllocation(type, vehicle), vehicle?.vehicleType ?? null)
  requireNoOverlap(db, slot.id, from, until)
  if (vehicle) requireVehicleFree(db, vehicle.id, from, until)
  const allocation = allocate(db, { societyId, slotId: slot.id, allocationType: type, status: 'ACTIVE', flatId, vehicleId: vehicle?.id ?? null, validFrom: from, validUntil: until, requestId: null, notes: trimToNull(b.notes) })
  if (vehicle && b.issuePermit !== false) {
    issue(db, {
      societyId, type: permitTypeFor(type, vehicle), status: 'ACTIVE', holderName: holderName(db, vehicle, flatId), vehicleNumber: vehicle.registrationNumber, vehicleType: vehicle.vehicleType,
      vehicleId: vehicle.id, flatId, slotId: slot.id, areaId: slot.areaId, allocationId: allocation.id, validFrom: from, validUntil: until, issuedBy: actor(user), conditions: [],
    })
  }
  audit(db, societyId, user, 'PARKING_ALLOCATION_CREATED', 'PARKING_ALLOCATION', allocation.id, `Slot ${slot.number} allocated (${type})`)
  if (flatId) notify(db, flatResidentIds(db, [flatId]), 'PARKING_UPDATE', 'Parking slot allocated', `Slot ${slot.number} has been allocated to your flat.`, 'PARKING_ALLOCATION', allocation.id)
  return { status: 201, data: toAllocation(db, allocation) }
})

route('PATCH', '/parking/allocations/:id', ({ req, db }) => {
  const { user, societyId } = ctx(db, req)
  const a = inScope(db.parking.allocations.find((x) => x.id === req.params.id), societyId, notFound.allocation)
  const b = bodyOf<{ validUntil?: string | null; vehicleId?: string | null; status?: AllocationStatus; reason?: string | null; notes?: string | null }>(req)
  new Validator().maxLength(b.reason ?? '', 200, 'reason').maxLength(b.notes ?? '', 300, 'notes').done()
  const requireLive = () => {
    if (!isLive(a)) throw fail.conflict('ALLOCATION_NOT_ACTIVE', 'This allocation has ended.')
  }
  if (b.vehicleId && b.vehicleId !== a.vehicleId) {
    requireLive()
    const vehicle = requireApprovedVehicle(db, b.vehicleId, societyId)
    if (a.flatId && vehicle.flatId !== a.flatId) throw fail.field('VALIDATION_FAILED', 'vehicleId', 'This vehicle belongs to another flat.')
    const slot = db.parking.slots.find((s) => s.id === a.slotId)!
    requireSuitable(db, slot, null, vehicle.vehicleType)
    requireVehicleFree(db, vehicle.id, a.validFrom, a.validUntil, a.id)
    for (const p of db.parking.permits.filter((x) => x.allocationId === a.id && ['ACTIVE', 'SUSPENDED', 'PENDING_PAYMENT'].includes(x.status))) Object.assign(p, { status: 'REVOKED', revokedAt: now(), revokeReason: 'Vehicle changed' })
    a.vehicleId = vehicle.id
    issue(db, {
      societyId, type: permitTypeFor(a.allocationType, vehicle), status: 'ACTIVE', holderName: holderName(db, vehicle, a.flatId), vehicleNumber: vehicle.registrationNumber, vehicleType: vehicle.vehicleType,
      vehicleId: vehicle.id, flatId: a.flatId, slotId: slot.id, areaId: slot.areaId, allocationId: a.id, validFrom: Date.parse(a.validFrom) > Date.now() ? a.validFrom : now(), validUntil: a.validUntil, issuedBy: actor(user), conditions: [],
    })
  }
  if (b.validUntil) {
    requireLive()
    const until = instant(b.validUntil, 'validUntil')!
    if (Date.parse(until) <= Date.parse(a.validFrom)) throw fail.field('INVALID_PARKING_WINDOW', 'validUntil', 'The end must be after the start.')
    requireNoOverlap(db, a.slotId, a.validFrom, until, a.id)
    a.validUntil = until
    for (const p of db.parking.permits.filter((x) => x.allocationId === a.id && ['ACTIVE', 'SUSPENDED', 'PENDING_PAYMENT'].includes(x.status))) p.validUntil = until
  }
  if (b.status && b.status !== a.status) {
    const reason = trimToNull(b.reason)
    if (b.status === 'REVOKED') {
      requireLive()
      endAllocation(db, a, 'REVOKED', reason ?? 'Cancelled by the society office')
      if (a.flatId) notify(db, flatResidentIds(db, [a.flatId]), 'PARKING_UPDATE', 'Parking allocation ended', 'A parking slot allocation of your flat has been cancelled by the society office.', 'PARKING_ALLOCATION', a.id)
    } else if (b.status === 'SUSPENDED') {
      if (a.status !== 'ACTIVE') throw fail.conflict('ALLOCATION_NOT_ACTIVE', 'Only active allocations can be suspended.')
      a.status = 'SUSPENDED'
      for (const p of db.parking.permits.filter((x) => x.allocationId === a.id && x.status === 'ACTIVE')) p.status = 'SUSPENDED'
    } else if (b.status === 'ACTIVE') {
      if (a.status !== 'SUSPENDED') throw fail.conflict('ALLOCATION_NOT_ACTIVE', 'Only suspended allocations can be resumed.')
      a.status = 'ACTIVE'
      for (const p of db.parking.permits.filter((x) => x.allocationId === a.id && x.status === 'SUSPENDED')) p.status = 'ACTIVE'
    } else {
      throw fail.field('VALIDATION_FAILED', 'status', 'Use REVOKED, SUSPENDED or ACTIVE.')
    }
  }
  if (b.notes !== undefined) a.notes = trimToNull(b.notes)
  audit(db, societyId, user, 'PARKING_ALLOCATION_UPDATED', 'PARKING_ALLOCATION', a.id, 'Parking allocation updated')
  return toAllocation(db, a)
})

route('POST', '/parking/allocations/:id/transfer', ({ req, db }) => {
  const { user, societyId } = ctx(db, req)
  const old = inScope(db.parking.allocations.find((x) => x.id === req.params.id), societyId, notFound.allocation)
  const b = bodyOf<{ slotId?: string; flatId?: string | null; vehicleId?: string | null; reason?: string | null }>(req)
  new Validator().required(b.slotId, 'slotId', 'must not be null').maxLength(b.reason ?? '', 200, 'reason').done()
  if (!isLive(old)) throw fail.conflict('ALLOCATION_NOT_ACTIVE', 'This allocation has ended.')
  const from = Date.parse(old.validFrom) > Date.now() ? old.validFrom : now()
  const vehicle = b.vehicleId ? requireApprovedVehicle(db, b.vehicleId, societyId) : db.parking.vehicles.find((v) => v.id === old.vehicleId)
  const flatId = b.flatId ?? (b.vehicleId && vehicle ? vehicle.flatId : old.flatId)
  if (flatId) requireFlat(db, flatId, societyId)
  const slot = inScope(db.parking.slots.find((s) => s.id === b.slotId), societyId, notFound.slot)
  const oldSlot = db.parking.slots.find((s) => s.id === old.slotId)
  // Validate the target before ending the old allocation (the backend does both in one transaction).
  requireSuitable(db, slot, usagesForAllocation(old.allocationType, vehicle), vehicle?.vehicleType ?? null)
  requireNoOverlap(db, slot.id, from, old.validUntil, old.id)
  if (vehicle) requireVehicleFree(db, vehicle.id, from, old.validUntil, old.id)
  const reason = trimToNull(b.reason)
  endAllocation(db, old, 'REVOKED', `Transferred${reason ? `: ${reason}` : ''}`)
  const moved = allocate(db, { societyId, slotId: slot.id, allocationType: old.allocationType, status: 'ACTIVE', flatId, vehicleId: vehicle?.id ?? null, validFrom: from, validUntil: old.validUntil, requestId: old.requestId, notes: old.notes })
  if (vehicle) {
    issue(db, {
      societyId, type: permitTypeFor(old.allocationType, vehicle), status: 'ACTIVE', holderName: holderName(db, vehicle, flatId), vehicleNumber: vehicle.registrationNumber, vehicleType: vehicle.vehicleType,
      vehicleId: vehicle.id, flatId, slotId: slot.id, areaId: slot.areaId, allocationId: moved.id, validFrom: from, validUntil: old.validUntil, issuedBy: actor(user), conditions: [],
    })
  }
  audit(db, societyId, user, 'PARKING_ALLOCATION_TRANSFERRED', 'PARKING_ALLOCATION', moved.id, `Allocation moved from ${oldSlot?.number ?? '?'} to ${slot.number}`)
  if (flatId) notify(db, flatResidentIds(db, [flatId]), 'PARKING_UPDATE', 'Parking slot changed', `Your parking slot is now ${slot.number}.`, 'PARKING_ALLOCATION', moved.id)
  return toAllocation(db, moved)
})

// ================================================================ permits

const PERMIT_TYPES: PermitType[] = ['RESIDENT', 'TEMPORARY', 'VISITOR', 'PAID_MONTHLY', 'SOCIETY', 'STAFF', 'SERVICE', 'EMERGENCY']

route('GET', '/parking/permits', ({ req, db }) => {
  const { societyId } = ctx(db, req)
  const q = req.query
  const status = enumValue(q.status, ['ACTIVE', 'PENDING_PAYMENT', 'EXPIRED', 'REVOKED', 'SUSPENDED'] as PermitRow['status'][], 'status')
  const type = enumValue(q.type, PERMIT_TYPES, 'type')
  const needle = q.q ? normalizeNumber(q.q) : ''
  const items = db.parking.permits
    .filter((p) => p.societyId === societyId)
    .filter((p) => !status || p.status === status)
    .filter((p) => !type || p.type === type)
    .filter((p) => !q.q || (needle && (normalizeNumber(p.permitNumber).includes(needle) || p.vehicleNumber.includes(needle))) || matchesQuery(q.q, p.holderName))
    .sort((a, b) => b.validFrom.localeCompare(a.validFrom))
  const { page, size } = pageParams(req)
  const pageData = paginate(items, page, size)
  return { ...pageData, content: pageData.content.map((p) => toPermit(db, p)) }
})

route('GET', '/parking/permits/:id', ({ req, db }) => {
  const { societyId } = ctx(db, req)
  return toPermit(db, inScope(db.parking.permits.find((p) => p.id === req.params.id), societyId, notFound.permit))
})

route('POST', '/parking/permits', ({ req, db }) => {
  const { user, societyId } = ctx(db, req)
  const b = bodyOf<IssuePermitRequest>(req)
  const type = enumValue(b.type, PERMIT_TYPES, 'type', true)!
  if (type === 'PAID_MONTHLY') throw fail.field('VALIDATION_FAILED', 'type', 'Paid monthly permits come from paid permit requests.')
  new Validator()
    .maxLength(b.holderName ?? '', 80, 'holderName')
    .check(!b.conditions || (b.conditions.length <= 10 && b.conditions.every((c) => typeof c === 'string' && c.trim() && c.length <= 200)), 'conditions', 'Up to 10 conditions of at most 200 characters')
    .check(!!b.vehicleId || !!b.vehicleNumber, 'vehicleNumber', 'Choose a registered vehicle or enter the vehicle number')
    .done()
  const settings = settingsOf(db, societyId)
  const vehicle = b.vehicleId ? requireApprovedVehicle(db, b.vehicleId, societyId) : undefined
  const vehicleNumber = vehicle?.registrationNumber ?? normalizeNumber(b.vehicleNumber)
  if (!vehicle && !validNumber(vehicleNumber, settings.vehicleNumberFormat) && !validNumber(vehicleNumber, 'GENERIC')) throw fail.field('INVALID_VEHICLE_NUMBER', 'vehicleNumber', 'Enter a valid vehicle number.')
  const vehicleType = vehicle?.vehicleType ?? enumValue(b.vehicleType, ALL_TYPES, 'vehicleType') ?? null
  if (!vehicle && !vehicleType) throw fail.field('VALIDATION_FAILED', 'vehicleType', 'Choose the vehicle type')
  const from = instant(b.validFrom, 'validFrom') ?? now()
  const until = instant(b.validUntil, 'validUntil')
  if (until && Date.parse(until) <= Date.parse(from)) throw fail.field('INVALID_PARKING_WINDOW', 'validUntil', 'The end must be after the start.')
  if (type === 'TEMPORARY' || type === 'VISITOR') {
    if (!until) throw fail.field('VALIDATION_FAILED', 'validUntil', 'Temporary permits need an end date.')
    if (type === 'TEMPORARY' && Date.parse(until) - Date.parse(from) > settings.maxTemporaryPermitDays * 86_400_000) {
      throw fail.field('INVALID_PARKING_WINDOW', 'validUntil', `Temporary permits can last at most ${settings.maxTemporaryPermitDays} days.`)
    }
  }
  const flatId = b.flatId ?? vehicle?.flatId ?? null
  if (flatId) requireFlat(db, flatId, societyId)
  let allocationId: string | null = null
  let slot: SlotRow | undefined
  if (b.slotId) {
    slot = inScope(db.parking.slots.find((s) => s.id === b.slotId), societyId, notFound.slot)
    const allocationType: AllocationType = type === 'RESIDENT' ? 'PERMANENT' : type === 'TEMPORARY' ? 'TEMPORARY' : type === 'VISITOR' ? 'VISITOR' : 'SOCIETY'
    if ((allocationType === 'PERMANENT' || allocationType === 'TEMPORARY') && !flatId) throw fail.field('VALIDATION_FAILED', 'flatId', 'Resident permits with a slot belong to a flat.')
    requireSuitable(db, slot, usagesForAllocation(allocationType, vehicle), vehicleType)
    requireNoOverlap(db, slot.id, from, until)
    if (vehicle) requireVehicleFree(db, vehicle.id, from, until)
    allocationId = allocate(db, { societyId, slotId: slot.id, allocationType, status: 'ACTIVE', flatId, vehicleId: vehicle?.id ?? null, validFrom: from, validUntil: until, requestId: null, notes: null }).id
  }
  const permit = issue(db, {
    societyId, type, status: 'ACTIVE', holderName: trimToNull(b.holderName) ?? holderName(db, vehicle, flatId), vehicleNumber, vehicleType, vehicleId: vehicle?.id ?? null, flatId,
    slotId: slot?.id ?? null, areaId: slot?.areaId ?? b.areaId ?? null, allocationId, validFrom: from, validUntil: until, issuedBy: actor(user), conditions: (b.conditions ?? []).map((c) => c.trim()),
  })
  audit(db, societyId, user, 'PARKING_PERMIT_ISSUED', 'PARKING_PERMIT', permit.id, `Permit ${permit.permitNumber} issued for ${vehicleNumber}`)
  if (flatId) notify(db, flatResidentIds(db, [flatId]), 'PARKING_UPDATE', 'Parking permit issued', `Permit ${permit.permitNumber} was issued for ${vehicleNumber}.`, 'PARKING_PERMIT', permit.id)
  return { status: 201, data: toPermit(db, permit) }
})

route('POST', '/parking/permits/:id/revoke', ({ req, db }) => {
  const { user, societyId } = ctx(db, req)
  const p = inScope(db.parking.permits.find((x) => x.id === req.params.id), societyId, notFound.permit)
  const reason = trimToNull(bodyOf<{ reason?: string }>(req).reason)
  if (!reason) throw fail.field('VALIDATION_FAILED', 'reason', 'A reason is required')
  if (!['ACTIVE', 'PENDING_PAYMENT', 'SUSPENDED'].includes(p.status)) throw fail.conflict('PERMIT_NOT_ACTIVE', 'This permit is not active.')
  Object.assign(p, { status: 'REVOKED', revokedAt: now(), revokeReason: reason })
  const allocation = db.parking.allocations.find((a) => a.id === p.allocationId)
  if (allocation && isLive(allocation)) endAllocation(db, allocation, 'REVOKED', `Permit revoked: ${reason}`)
  audit(db, societyId, user, 'PARKING_PERMIT_REVOKED', 'PARKING_PERMIT', p.id, `Permit ${p.permitNumber} revoked`)
  if (p.flatId) notify(db, flatResidentIds(db, [p.flatId]), 'PARKING_UPDATE', 'Parking permit revoked', `Permit ${p.permitNumber} has been revoked by the society office.`, 'PARKING_PERMIT', p.id)
  return toPermit(db, p)
})

// ================================================================ requests (resident requests + visitor parking)

function listRequests(db: MockDb, req: MockRequest, visitorOnly: boolean) {
  const { societyId } = ctx(db, req)
  const status = enumValue(req.query.status, ['PENDING', 'APPROVED', 'REJECTED', 'EXPIRED', 'CANCELLED'] as const, 'status')
  const type = enumValue(req.query.type, ['ADDITIONAL_SLOT', 'TEMPORARY_PERMIT', 'VISITOR_SLOT', 'PAID_PERMIT'] as const, 'type')
  const items = db.parking.requests
    .filter((r) => r.societyId === societyId)
    .filter((r) => !status || r.status === status)
    .filter((r) => !type || r.type === type)
    .filter((r) => !visitorOnly || r.type === 'VISITOR_SLOT')
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const { page, size } = pageParams(req)
  const pageData = paginate(items, page, size)
  return { ...pageData, content: pageData.content.map((r) => toRequest(db, r)) }
}

route('GET', '/parking/requests', ({ req, db }) => listRequests(db, req, false))
route('GET', '/parking/visitor-requests', ({ req, db }) => listRequests(db, req, true))
for (const base of ['/parking/requests', '/parking/visitor-requests']) {
  route('GET', `${base}/:id`, ({ req, db }) => {
    const { societyId } = ctx(db, req)
    return toRequest(db, inScope(db.parking.requests.find((r) => r.id === req.params.id), societyId, notFound.request))
  })
}

/** ParkingRequestService.usagesFor */
function usagesForRequest(r: RequestRow): ParkingUsage[] {
  switch (r.type) {
    case 'ADDITIONAL_SLOT':
    case 'TEMPORARY_PERMIT':
      return servingCategory('RESIDENT')
    case 'PAID_PERMIT':
      return ['PAID', 'COMMON', 'RESIDENT']
    case 'VISITOR_SLOT':
      return r.parkingType === 'PAID' ? servedBy('PAID') : servedBy('VISITOR')
  }
}

function approveRequest(db: MockDb, req: MockRequest) {
  const { user, societyId } = ctx(db, req)
  const r = inScope(db.parking.requests.find((x) => x.id === req.params.id), societyId, notFound.request)
  const b = bodyOf<{ slotId?: string | null; remarks?: string | null }>(req)
  new Validator().maxLength(b.remarks ?? '', 300, 'remarks').done()
  if (r.status !== 'PENDING') throw fail.conflict('REQUEST_ALREADY_DECIDED', 'This request has already been decided.')
  const usages = usagesForRequest(r)
  const from = r.validFrom ?? now()
  const vehicle = r.vehicleId ? db.parking.vehicles.find((v) => v.id === r.vehicleId) : undefined
  const vehicleType = r.vehicleType ?? vehicle?.vehicleType ?? null
  let slot: SlotRow | undefined
  if (b.slotId) {
    slot = inScope(db.parking.slots.find((s) => s.id === b.slotId), societyId, notFound.slot)
    requireSuitable(db, slot, usages, vehicleType)
    requireNoOverlap(db, slot.id, from, r.validUntil)
  } else if (r.type !== 'TEMPORARY_PERMIT') {
    const candidates = freeSlots(db, societyId, usages, vehicleType, from, r.validUntil).sort(
      (a, b2) => Number(b2.areaId === r.preferredAreaId) - Number(a.areaId === r.preferredAreaId) || a.number.localeCompare(b2.number, 'en', { numeric: true }),
    )
    slot = candidates[0]
    if (!slot && r.type !== 'PAID_PERMIT') throw fail.conflict('PARKING_UNAVAILABLE', 'No suitable slot is free for this period.')
  }
  if (vehicle && slot) requireVehicleFree(db, vehicle.id, from, r.validUntil)
  const by = actor(user)
  const vehicleNumber = vehicle?.registrationNumber ?? r.vehicleNumber ?? ''
  let allocation: AllocationRow | undefined
  if (slot) {
    const type: AllocationType = r.type === 'VISITOR_SLOT' ? 'VISITOR' : r.type === 'PAID_PERMIT' ? 'PAID' : r.validUntil ? 'TEMPORARY' : 'PERMANENT'
    allocation = allocate(db, { societyId, slotId: slot.id, allocationType: type, status: r.type === 'PAID_PERMIT' ? 'PENDING' : 'ACTIVE', flatId: r.flatId, vehicleId: vehicle?.id ?? null, validFrom: from, validUntil: r.validUntil, requestId: r.id, notes: null })
  }
  const permitType: PermitType = r.type === 'VISITOR_SLOT' ? 'VISITOR' : r.type === 'PAID_PERMIT' ? 'PAID_MONTHLY' : r.type === 'TEMPORARY_PERMIT' || r.validUntil ? 'TEMPORARY' : 'RESIDENT'
  const permit = issue(db, {
    societyId, type: permitType, status: r.type === 'PAID_PERMIT' ? 'PENDING_PAYMENT' : 'ACTIVE', holderName: r.visitor?.name ?? holderName(db, vehicle, r.flatId), vehicleNumber, vehicleType,
    vehicleId: vehicle?.id ?? null, flatId: r.flatId, slotId: slot?.id ?? null, areaId: slot?.areaId ?? r.preferredAreaId, allocationId: allocation?.id ?? null, validFrom: from, validUntil: r.validUntil,
    issuedBy: by, conditions: [],
  })
  if (r.type === 'PAID_PERMIT') {
    const rate = db.parking.rates.find((x) => x.id === r.rateId)
    const settings = settingsOf(db, societyId)
    const amount = rate && r.validUntil ? calculate(rate, settings.currency, Date.parse(from), Date.parse(r.validUntil), null, 0).total : 0
    db.parking.payments.push({
      id: newId(), societyId, status: 'PENDING', amountPaise: amount, currency: settings.currency, method: null, purpose: 'PERMIT', sessionId: null, permitId: permit.id, flatId: r.flatId,
      vehicleNumber, description: `Monthly permit ${permit.permitNumber}`, reference: null, payerName: holderName(db, vehicle, r.flatId), createdAt: now(), paidAt: null, refundedAt: null,
      recordedBy: by, confirmedBy: null, statusReason: null, receiptId: null, history: [{ type: 'CREATED', status: 'PENDING', amountPaise: amount, method: null, reference: null, reason: null, actor: by, at: now() }],
    })
  }
  Object.assign(r, { status: 'APPROVED', decidedAt: now(), decidedBy: by, decisionRemarks: trimToNull(b.remarks), slotId: slot?.id ?? null, permitId: permit.id, allocationId: allocation?.id ?? null })
  audit(db, societyId, user, 'PARKING_REQUEST_APPROVED', 'PARKING_REQUEST', r.id, `Request ${r.referenceNumber} approved${slot ? ` (slot ${slot.number})` : ''}`)
  notify(db, flatResidentIds(db, [r.flatId]), 'PARKING_UPDATE', 'Parking request approved', `Your request ${r.referenceNumber} has been approved${slot ? ` · slot ${slot.number}` : ''}.`, 'PARKING_REQUEST', r.id)
  return toRequest(db, r)
}

function rejectRequest(db: MockDb, req: MockRequest) {
  const { user, societyId } = ctx(db, req)
  const r = inScope(db.parking.requests.find((x) => x.id === req.params.id), societyId, notFound.request)
  const remarks = trimToNull(bodyOf<{ remarks?: string }>(req).remarks)
  if (!remarks) throw fail.field('VALIDATION_FAILED', 'remarks', 'Remarks are required')
  new Validator().maxLength(remarks, 300, 'remarks').done()
  if (r.status !== 'PENDING') throw fail.conflict('REQUEST_ALREADY_DECIDED', 'This request has already been decided.')
  Object.assign(r, { status: 'REJECTED', decidedAt: now(), decidedBy: actor(user), decisionRemarks: remarks })
  audit(db, societyId, user, 'PARKING_REQUEST_REJECTED', 'PARKING_REQUEST', r.id, `Request ${r.referenceNumber} rejected`)
  notify(db, flatResidentIds(db, [r.flatId]), 'PARKING_UPDATE', 'Parking request rejected', `Your request ${r.referenceNumber} was not approved.`, 'PARKING_REQUEST', r.id)
  return toRequest(db, r)
}

for (const base of ['/parking/requests', '/parking/visitor-requests']) {
  route('POST', `${base}/:id/approve`, ({ req, db }) => approveRequest(db, req))
  route('POST', `${base}/:id/reject`, ({ req, db }) => rejectRequest(db, req))
}

// Residents create requests in the app; the admin role is refused like the backend's @PreAuthorize.
for (const path of ['/parking/requests', '/parking/visitor-requests']) {
  route('POST', path, () => {
    throw fail.forbidden()
  })
}

// ================================================================ sessions & gate (read only for admins)

route('GET', '/parking/sessions', ({ req, db }) => {
  const { societyId } = ctx(db, req)
  const q = req.query
  const scope = enumValue(q.scope, ['MINE', 'ACTIVE', 'OVERSTAY', 'HISTORY'] as const, 'scope') ?? 'HISTORY'
  const category = enumValue(q.category, CATEGORIES, 'category')
  const from = instant(q.from, 'from')
  const to = instant(q.to, 'to')
  const needle = q.q ? normalizeNumber(q.q) : ''
  const nowMs = Date.now()
  const items = db.parking.sessions
    .filter((s) => s.societyId === societyId)
    .filter((s) => (scope === 'ACTIVE' ? s.status === 'ACTIVE' : scope === 'OVERSTAY' ? isOverstay(db, s, nowMs) : true))
    .filter((s) => !q.vehicleId || s.vehicleId === q.vehicleId)
    .filter((s) => !category || s.category === category)
    .filter((s) => q.paid !== 'true' || !!s.rateId)
    .filter((s) => !from || s.entryAt >= from)
    .filter((s) => !to || s.entryAt < to)
    .filter((s) => !needle || s.vehicleNumber.includes(needle))
    .sort((a, b) => b.entryAt.localeCompare(a.entryAt))
  const { page, size } = pageParams(req)
  const pageData = paginate(items, page, size)
  return { ...pageData, content: pageData.content.map((s) => toSession(db, s, false, nowMs)) }
})

route('GET', '/parking/sessions/:id', ({ req, db }) => {
  const { societyId } = ctx(db, req)
  return toSession(db, inScope(db.parking.sessions.find((s) => s.id === req.params.id), societyId, notFound.session), true)
})

route('POST', '/parking/sessions/:id/cancel', ({ req, db }) => {
  const { user, societyId } = ctx(db, req)
  const s: SessionRow = inScope(db.parking.sessions.find((x) => x.id === req.params.id), societyId, notFound.session)
  const reason = trimToNull(bodyOf<{ reason?: string }>(req).reason)
  if (!reason) throw fail.field('VALIDATION_FAILED', 'reason', 'A reason is required')
  new Validator().maxLength(reason, 200, 'reason').done()
  if (s.status !== 'ACTIVE') throw fail.conflict('SESSION_ALREADY_CLOSED', 'This session is already closed.')
  Object.assign(s, { status: 'CANCELLED', cancelledAt: now(), cancelReason: reason })
  audit(db, societyId, user, 'PARKING_SESSION_CANCELLED', 'PARKING_SESSION', s.id, `Entry of ${s.vehicleNumber} cancelled`)
  return toSession(db, s, true)
})

// Entry, exit, verification and gate payments are GUARD actions (403 for admins, as in the backend).
for (const [method, path] of [['POST', '/parking/verifications'], ['POST', '/parking/sessions'], ['POST', '/parking/sessions/:id/close'], ['POST', '/parking/sessions/:id/payments']] as const) {
  route(method, path, () => {
    throw fail.forbidden()
  })
}

route('GET', '/guards/parking/dashboard', ({ req, db }) => {
  const { societyId } = ctx(db, req)
  const nowMs = Date.now()
  const dayStart = new Date(nowMs)
  dayStart.setHours(0, 0, 0, 0)
  const startIso = dayStart.toISOString()
  const sessions = db.parking.sessions.filter((s) => s.societyId === societyId)
  return {
    vehiclesInside: sessions.filter((s) => s.status === 'ACTIVE').length,
    todayEntries: sessions.filter((s) => s.entryAt >= startIso).length,
    todayExits: sessions.filter((s) => s.exitAt && s.exitAt >= startIso).length,
    visitorVehiclesWaiting: db.parking.requests.filter((r) => r.societyId === societyId && r.type === 'VISITOR_SLOT' && r.status === 'APPROVED' && r.validFrom && Date.parse(r.validFrom) <= nowMs + 30 * 60_000 && !sessions.some((s) => s.parkingRequestId === r.id)).length,
    pendingRequests: db.parking.requests.filter((r) => r.societyId === societyId && r.status === 'PENDING').length,
    activePaidSessions: sessions.filter((s) => s.status === 'ACTIVE' && !!s.rateId).length,
    overstayCount: sessions.filter((s) => isOverstay(db, s, nowMs)).length,
    areas: db.parking.areas.filter((a) => a.societyId === societyId && a.status === 'ACTIVE').map((a) => toArea(db, a, nowMs)),
    recentSessions: [...sessions].sort((a, b) => (b.exitAt ?? b.entryAt).localeCompare(a.exitAt ?? a.entryAt)).slice(0, 10).map((s) => toSession(db, s, false, nowMs)),
  }
})
