// DEVELOPMENT ONLY. Mock of the amenity booking API proposed in docs/contracts/amenities.md (admin side).

import { dayOfWeek, minutesOf, SLOT_LENGTHS, slotTimes } from '@/features/amenities/slots'
import type { Amenity, AmenityBooking, DayOfWeek } from '@/features/amenities/types'
import type { Money } from '@/types/api'
import { toLocalDateString } from '@/utils/format'
import type { AmenityRow, BookingRow } from '../amenitiesDb'
import { adminContext, audit, flatRef, flatResidentIds, inScope, notify } from '../context'
import type { MockDb } from '../db'
import { bodyOf, fail, paginate, pageParams, route } from '../http'
import { newId } from '../prng'
import { trimToNull, Validator } from '../validate'

const AMENITY_NOT_FOUND: [string, string] = ['AMENITY_NOT_FOUND', 'This amenity no longer exists.']
const BOOKING_NOT_FOUND: [string, string] = ['BOOKING_NOT_FOUND', 'This booking no longer exists.']
const DAYS: DayOfWeek[] = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY']
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const AMOUNT_RE = /^\d{1,8}(\.\d{1,2})?$/

const today = () => toLocalDateString(new Date())
const money = (amount: string | null): Money | null => (amount === null ? null : { amount: Number(amount).toFixed(2), currency: 'INR' })
const live = (b: BookingRow) => b.status === 'PENDING' || b.status === 'APPROVED'

/** Approved bookings in one slot (date + start time) of an amenity: the double-booking count. */
const approvedIn = (db: MockDb, amenityId: string, date: string, startTime: string) =>
  db.amenities.bookings.filter((b) => b.amenityId === amenityId && b.date === date && b.startTime === startTime && b.status === 'APPROVED').length

function toAmenity(db: MockDb, a: AmenityRow): Amenity {
  const mine = db.amenities.bookings.filter((b) => b.amenityId === a.id)
  const t = today()
  return {
    id: a.id, name: a.name, description: a.description, capacity: a.capacity, openDays: [...a.openDays], openTime: a.openTime, closeTime: a.closeTime,
    slotMinutes: a.slotMinutes, advanceBookingDays: a.advanceBookingDays, charge: money(a.chargeAmount), requiresApproval: a.requiresApproval, status: a.status,
    blackoutDates: a.blackoutDates.map((b) => ({ ...b })), upcomingBookings: mine.filter((b) => live(b) && b.date >= t).length, totalBookings: mine.length,
    createdAt: a.createdAt, updatedAt: a.updatedAt,
  }
}

function toBooking(db: MockDb, b: BookingRow): AmenityBooking {
  const a = db.amenities.amenities.find((x) => x.id === b.amenityId)!
  const user = db.users.find((u) => u.id === b.bookedByUserId)
  return {
    id: b.id, amenity: { id: a.id, name: a.name }, flat: flatRef(db, b.flatId), bookedBy: { name: user?.name ?? 'Resident', mobile: user?.mobile ?? null },
    date: b.date, startTime: b.startTime, endTime: b.endTime, guests: b.guests, note: b.note, status: b.status, charge: money(b.chargeAmount),
    slot: { approved: approvedIn(db, a.id, b.date, b.startTime), capacity: a.capacity },
    decidedBy: b.decidedByName, decidedAt: b.decidedAt, rejectionReason: b.rejectionReason, createdAt: b.createdAt,
  }
}

type AmenityBody = { name: string; description: string | null; capacity: number; openDays: DayOfWeek[]; openTime: string; closeTime: string; slotMinutes: number; advanceBookingDays: number; chargeAmount: string | null; requiresApproval: boolean }

function validated(db: MockDb, societyId: string, raw: Partial<AmenityBody>, selfId?: string): AmenityBody {
  const v = new Validator()
  const name = trimToNull(raw.name)
  v.check(!!name && name.length >= 2 && name.length <= 60, 'name', 'Name must be 2–60 characters')
  v.maxLength(raw.description, 300, 'description')
  v.check(Number.isInteger(raw.capacity) && raw.capacity! >= 1 && raw.capacity! <= 500, 'capacity', 'Capacity must be 1–500')
  const days = Array.isArray(raw.openDays) ? raw.openDays : []
  v.check(days.length > 0 && days.every((d) => DAYS.includes(d)) && new Set(days).size === days.length, 'openDays', 'Choose at least one day')
  const timesOk = TIME_RE.test(raw.openTime ?? '') && TIME_RE.test(raw.closeTime ?? '')
  v.check(TIME_RE.test(raw.openTime ?? ''), 'openTime', 'Use HH:MM')
  v.check(timesOk ? minutesOf(raw.openTime!) < minutesOf(raw.closeTime!) : TIME_RE.test(raw.closeTime ?? ''), 'closeTime', 'Must be after opening time')
  v.check((SLOT_LENGTHS as readonly number[]).includes(raw.slotMinutes ?? 0) && (!timesOk || minutesOf(raw.closeTime!) - minutesOf(raw.openTime!) >= raw.slotMinutes!), 'slotMinutes', 'Slot length must fit in the opening hours')
  v.check(Number.isInteger(raw.advanceBookingDays) && raw.advanceBookingDays! >= 1 && raw.advanceBookingDays! <= 180, 'advanceBookingDays', 'Booking window must be 1–180 days')
  v.check(raw.chargeAmount === null || raw.chargeAmount === undefined || AMOUNT_RE.test(String(raw.chargeAmount)), 'chargeAmount', 'Use a number with up to 2 decimals')
  v.done()
  if (db.amenities.amenities.some((a) => a.societyId === societyId && a.id !== selfId && a.name.toLowerCase() === name!.toLowerCase())) {
    throw fail.field('AMENITY_NAME_TAKEN', 'name', 'Another amenity already has this name.', 409)
  }
  return {
    name: name!, description: trimToNull(raw.description), capacity: raw.capacity!, openDays: DAYS.filter((d) => days.includes(d)), openTime: raw.openTime!, closeTime: raw.closeTime!,
    slotMinutes: raw.slotMinutes!, advanceBookingDays: raw.advanceBookingDays!, chargeAmount: raw.chargeAmount == null ? null : Number(raw.chargeAmount).toFixed(2), requiresApproval: !!raw.requiresApproval,
  }
}

const findAmenity = (db: MockDb, id: string, societyId: string) => inScope(db.amenities.amenities.find((a) => a.id === id), societyId, AMENITY_NOT_FOUND)

// ---------------------------------------------------------------- amenities

route('GET', '/amenities', ({ req, db }) => {
  const { societyId } = adminContext(db, req)
  const { page, size } = pageParams(req)
  const rows = db.amenities.amenities
    .filter((a) => a.societyId === societyId && (!req.query.status || a.status === req.query.status))
    .sort((a, b) => a.name.localeCompare(b.name))
  const result = paginate(rows, page, size)
  return { ...result, content: result.content.map((a) => toAmenity(db, a)) }
})

route('GET', '/amenities/:id', ({ req, db }) => {
  const { societyId } = adminContext(db, req)
  return toAmenity(db, findAmenity(db, req.params.id, societyId))
})

route('POST', '/amenities', ({ req, db }) => {
  const { user, societyId } = adminContext(db, req)
  const body = validated(db, societyId, bodyOf<AmenityBody>(req))
  const at = new Date().toISOString()
  const row: AmenityRow = { id: newId(), societyId, ...body, status: 'ACTIVE', blackoutDates: [], createdAt: at, updatedAt: at }
  db.amenities.amenities.push(row)
  audit(db, societyId, user, 'AMENITY_CREATED', 'AMENITY', row.id, `Added amenity ${row.name}`)
  return { status: 201, data: toAmenity(db, row) }
})

route('PUT', '/amenities/:id', ({ req, db }) => {
  const { user, societyId } = adminContext(db, req)
  const row = findAmenity(db, req.params.id, societyId)
  Object.assign(row, validated(db, societyId, bodyOf<AmenityBody>(req), row.id), { updatedAt: new Date().toISOString() })
  audit(db, societyId, user, 'AMENITY_UPDATED', 'AMENITY', row.id, `Updated amenity ${row.name}`)
  return toAmenity(db, row)
})

route('PATCH', '/amenities/:id/status', ({ req, db }) => {
  const { user, societyId } = adminContext(db, req)
  const row = findAmenity(db, req.params.id, societyId)
  const { status } = bodyOf<{ status: string }>(req)
  if (status !== 'ACTIVE' && status !== 'INACTIVE') throw fail.validation([{ field: 'status', message: 'status must be ACTIVE or INACTIVE' }])
  Object.assign(row, { status, updatedAt: new Date().toISOString() }) // bookings are kept either way
  audit(db, societyId, user, status === 'ACTIVE' ? 'AMENITY_ACTIVATED' : 'AMENITY_DEACTIVATED', 'AMENITY', row.id, `${status === 'ACTIVE' ? 'Activated' : 'Deactivated'} ${row.name}`)
  return toAmenity(db, row)
})

route('DELETE', '/amenities/:id', ({ req, db }) => {
  const { user, societyId } = adminContext(db, req)
  const row = findAmenity(db, req.params.id, societyId)
  const count = db.amenities.bookings.filter((b) => b.amenityId === row.id).length
  if (count) throw fail.conflict('AMENITY_HAS_BOOKINGS', `${row.name} has ${count} booking${count === 1 ? '' : 's'} on record, so it cannot be deleted. Deactivate it instead.`)
  db.amenities.amenities = db.amenities.amenities.filter((a) => a.id !== row.id)
  audit(db, societyId, user, 'AMENITY_DELETED', 'AMENITY', row.id, `Deleted amenity ${row.name}`)
  return { status: 204 }
})

route('GET', '/amenities/:id/slots', ({ req, db }) => {
  const { societyId } = adminContext(db, req)
  const a = findAmenity(db, req.params.id, societyId)
  const date = req.query.date ?? ''
  if (!DATE_RE.test(date)) throw fail.validation([{ field: 'date', message: 'date must be YYYY-MM-DD' }])
  if (!a.openDays.includes(dayOfWeek(date)) || a.blackoutDates.some((b) => b.date === date)) return []
  return slotTimes(a.openTime, a.closeTime, a.slotMinutes).map((s) => {
    const inSlot = db.amenities.bookings.filter((b) => b.amenityId === a.id && b.date === date && b.startTime === s.startTime)
    const approved = inSlot.filter((b) => b.status === 'APPROVED').length
    return { ...s, approved, pending: inSlot.filter((b) => b.status === 'PENDING').length, capacity: a.capacity, available: approved < a.capacity }
  })
})

route('POST', '/amenities/:id/blackouts', ({ req, db }) => {
  const { user, societyId } = adminContext(db, req)
  const a = findAmenity(db, req.params.id, societyId)
  const body = bodyOf<{ date: string; reason: string }>(req)
  const reason = trimToNull(body.reason)
  const v = new Validator()
  v.check(DATE_RE.test(body.date ?? ''), 'date', 'Choose a date')
  v.check(!DATE_RE.test(body.date ?? '') || body.date! >= today(), 'date', 'Choose today or a later date')
  v.check(!!reason && reason.length <= 100, 'reason', 'Reason must be 1–100 characters')
  v.done()
  if (a.blackoutDates.some((b) => b.date === body.date)) throw fail.conflict('BLACKOUT_EXISTS', 'This day is already blacked out.')
  const booked = db.amenities.bookings.filter((b) => b.amenityId === a.id && b.date === body.date && b.status === 'APPROVED').length
  if (booked) throw fail.conflict('BLACKOUT_HAS_BOOKINGS', `${booked} approved booking${booked === 1 ? ' is' : 's are'} on that day. Reject ${booked === 1 ? 'it' : 'them'} first.`)
  a.blackoutDates.push({ date: body.date!, reason: reason! })
  a.updatedAt = new Date().toISOString()
  audit(db, societyId, user, 'AMENITY_BLACKOUT_ADDED', 'AMENITY', a.id, `Closed ${a.name} on ${body.date}`)
  return { status: 201, data: toAmenity(db, a) }
})

route('DELETE', '/amenities/:id/blackouts/:date', ({ req, db }) => {
  const { user, societyId } = adminContext(db, req)
  const a = findAmenity(db, req.params.id, societyId)
  if (!a.blackoutDates.some((b) => b.date === req.params.date)) throw fail.notFound('BLACKOUT_NOT_FOUND', 'That day is not blacked out.')
  a.blackoutDates = a.blackoutDates.filter((b) => b.date !== req.params.date)
  audit(db, societyId, user, 'AMENITY_BLACKOUT_REMOVED', 'AMENITY', a.id, `Reopened ${a.name} on ${req.params.date}`)
  return toAmenity(db, a)
})

// ---------------------------------------------------------------- bookings

route('GET', '/amenity-bookings', ({ req, db }) => {
  const { societyId } = adminContext(db, req)
  const { page, size } = pageParams(req)
  const { status, amenityId, from, to } = req.query
  const rows = db.amenities.bookings
    .filter((b) => b.societyId === societyId)
    .filter((b) => (!status || b.status === status) && (!amenityId || b.amenityId === amenityId) && (!from || b.date >= from) && (!to || b.date <= to))
    .sort((a, b) => (status === 'PENDING' ? a.createdAt.localeCompare(b.createdAt) : a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime)))
  const result = paginate(rows, page, size)
  return { ...result, content: result.content.map((b) => toBooking(db, b)) }
})

route('GET', '/amenity-bookings/:id', ({ req, db }) => {
  const { societyId } = adminContext(db, req)
  return toBooking(db, inScope(db.amenities.bookings.find((b) => b.id === req.params.id), societyId, BOOKING_NOT_FOUND))
})

route('POST', '/amenity-bookings/:id/approve', ({ req, db }) => {
  const { user, societyId } = adminContext(db, req)
  const b = inScope(db.amenities.bookings.find((x) => x.id === req.params.id), societyId, BOOKING_NOT_FOUND)
  const a = db.amenities.amenities.find((x) => x.id === b.amenityId)!
  if (b.status !== 'PENDING') throw fail.conflict('BOOKING_NOT_PENDING', 'This booking was already decided or cancelled.')
  if (a.status !== 'ACTIVE') throw fail.conflict('AMENITY_INACTIVE', `${a.name} is deactivated.`)
  if (a.blackoutDates.some((x) => x.date === b.date)) throw fail.conflict('DATE_BLACKED_OUT', `${a.name} is closed on that day.`)
  if (b.date < today()) throw fail.conflict('BOOKING_IN_PAST', 'This booking is for a day that has passed.')
  // Double-booking guard. The mock is single-threaded; the real backend must check this in the same transaction.
  if (approvedIn(db, a.id, b.date, b.startTime) >= a.capacity) throw fail.conflict('SLOT_FULL', `This ${a.name} slot is already fully booked.`)
  Object.assign(b, { status: 'APPROVED', decidedByName: user.name ?? 'Society office', decidedAt: new Date().toISOString() })
  notify(db, flatResidentIds(db, [b.flatId]), 'AMENITY_BOOKING_UPDATE', `${a.name} booking approved`, `${b.date} ${b.startTime}–${b.endTime}`, 'AMENITY_BOOKING', b.id)
  audit(db, societyId, user, 'AMENITY_BOOKING_APPROVED', 'AMENITY_BOOKING', b.id, `Approved ${a.name} for ${flatRef(db, b.flatId).label} on ${b.date} ${b.startTime}`)
  return toBooking(db, b)
})

route('POST', '/amenity-bookings/:id/reject', ({ req, db }) => {
  const { user, societyId } = adminContext(db, req)
  const b = inScope(db.amenities.bookings.find((x) => x.id === req.params.id), societyId, BOOKING_NOT_FOUND)
  const reason = trimToNull(bodyOf<{ reason: string }>(req).reason)
  new Validator().check(!!reason && reason.length <= 200, 'reason', 'Give a reason (at most 200 characters)').done()
  if (b.status !== 'PENDING') throw fail.conflict('BOOKING_NOT_PENDING', 'This booking was already decided or cancelled.')
  const a = db.amenities.amenities.find((x) => x.id === b.amenityId)!
  Object.assign(b, { status: 'REJECTED', rejectionReason: reason, decidedByName: user.name ?? 'Society office', decidedAt: new Date().toISOString() })
  notify(db, flatResidentIds(db, [b.flatId]), 'AMENITY_BOOKING_UPDATE', `${a.name} booking rejected`, reason ?? '', 'AMENITY_BOOKING', b.id)
  audit(db, societyId, user, 'AMENITY_BOOKING_REJECTED', 'AMENITY_BOOKING', b.id, `Rejected ${a.name} for ${flatRef(db, b.flatId).label}`)
  return toBooking(db, b)
})
