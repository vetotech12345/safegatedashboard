// The amenity mock must enforce the rules of docs/contracts/amenities.md (double-booking guard, never deleting an
// amenity with bookings, blackouts, validation) and the backend's tenant rules. Through the real API modules.
import { beforeEach, describe, expect, it } from 'vitest'
import { amenitiesApi, bookingsApi } from '@/features/amenities/api'
import type { AmenityRequest } from '@/features/amenities/types'
import { useSocietyStore } from '@/store/societyStore'
import { DEMO, setupMockApi, signInAs } from '@/test/utils'
import { toLocalDateString } from '@/utils/format'
import type { MockDb } from './db'

let db: MockDb
const society = (code: string) => db.societies.find((s) => s.code === code)!
const gw = () => society('GREENWOOD').id
const amenity = (name: string) => db.amenities.amenities.find((a) => a.societyId === gw() && a.name === name)!
const inDays = (n: number) => toLocalDateString(new Date(Date.now() + n * 86_400_000))

const body = (o: Partial<AmenityRequest> = {}): AmenityRequest => ({
  name: 'Badminton court', description: null, capacity: 2, openDays: ['SATURDAY', 'SUNDAY'], openTime: '07:00', closeTime: '12:00',
  slotMinutes: 90, advanceBookingDays: 14, chargeAmount: '250', requiresApproval: false, ...o,
})

beforeEach(() => {
  db = setupMockApi()
})

describe('tenant isolation', () => {
  it('reports another society’s amenity and booking as not found and refuses its X-Society-Id', async () => {
    await signInAs(DEMO.lakeviewAdmin)
    await expect(amenitiesApi.get(amenity('Clubhouse hall').id)).rejects.toMatchObject({ status: 404, code: 'AMENITY_NOT_FOUND' })
    const gwBooking = db.amenities.bookings.find((b) => b.societyId === gw() && b.status === 'PENDING')!
    await expect(bookingsApi.approve(gwBooking.id)).rejects.toMatchObject({ status: 404, code: 'BOOKING_NOT_FOUND' })
    useSocietyStore.setState({ societyId: gw() })
    await expect(amenitiesApi.list({})).rejects.toMatchObject({ status: 403, code: 'SOCIETY_ACCESS_DENIED' })
  })
})

describe('amenity CRUD', () => {
  it('creates an amenity with money as a decimal string and refuses a duplicate name', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const created = await amenitiesApi.create(body())
    expect(created).toMatchObject({ name: 'Badminton court', status: 'ACTIVE', charge: { amount: '250.00', currency: 'INR' }, totalBookings: 0, openDays: ['SATURDAY', 'SUNDAY'] })
    await expect(amenitiesApi.create(body({ name: 'badminton COURT' }))).rejects.toMatchObject({ status: 409, code: 'AMENITY_NAME_TAKEN', fieldErrors: { name: expect.any(String) } })
  })

  it('validates hours, slot length, capacity and days', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const err = await amenitiesApi.create(body({ openTime: '12:00', closeTime: '07:00', capacity: 0, openDays: [], slotMinutes: 50, chargeAmount: '1.234' })).catch((e) => e)
    expect(err).toMatchObject({ status: 400, code: 'VALIDATION_FAILED' })
    expect(Object.keys(err.fieldErrors).sort()).toEqual(['capacity', 'chargeAmount', 'closeTime', 'openDays', 'slotMinutes'])
    await expect(amenitiesApi.create(body({ openTime: '07:00', closeTime: '08:00', slotMinutes: 90 }))).rejects.toMatchObject({ fieldErrors: { slotMinutes: expect.any(String) } })
  })

  it('never hard-deletes an amenity with bookings, but deactivates it and keeps them', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const hall = amenity('Clubhouse hall')
    const before = db.amenities.bookings.filter((b) => b.amenityId === hall.id).length
    await expect(amenitiesApi.remove(hall.id)).rejects.toMatchObject({ status: 409, code: 'AMENITY_HAS_BOOKINGS' })
    const inactive = await amenitiesApi.setStatus(hall.id, { status: 'INACTIVE' })
    expect(inactive.status).toBe('INACTIVE')
    expect(db.amenities.bookings.filter((b) => b.amenityId === hall.id)).toHaveLength(before)
    // An amenity that was never booked can be deleted.
    await amenitiesApi.remove(amenity('Tennis court').id)
    expect(db.amenities.amenities.some((a) => a.name === 'Tennis court')).toBe(false)
  })
})

describe('slots and blackout dates', () => {
  it('builds slots from the hours, drops the one past closing time and counts bookings', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const hall = amenity('Clubhouse hall')
    const slots = await amenitiesApi.slots(hall.id, inDays(5))
    expect(slots.map((s) => s.startTime)).toEqual(['09:00', '11:00', '13:00', '15:00', '17:00', '19:00']) // 21:00 would end after 22:00
    expect(slots.find((s) => s.startTime === '11:00')).toMatchObject({ approved: 1, pending: 1, capacity: 1, available: false })
  })

  it('returns no slots on a closed weekday or a blackout date', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const pool = amenity('Swimming pool')
    let monday = 1
    while (new Date(Date.now() + monday * 86_400_000).getDay() !== 1) monday++
    expect(await amenitiesApi.slots(pool.id, inDays(monday))).toEqual([])
    expect(await amenitiesApi.slots(pool.id, pool.blackoutDates[0].date)).toEqual([])
  })

  it('refuses a blackout on a day with approved bookings, a duplicate, or a past day', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const hall = amenity('Clubhouse hall')
    await expect(amenitiesApi.addBlackout(hall.id, { date: inDays(5), reason: 'Painting' })).rejects.toMatchObject({ status: 409, code: 'BLACKOUT_HAS_BOOKINGS' })
    await expect(amenitiesApi.addBlackout(hall.id, { date: inDays(-1), reason: 'Too late' })).rejects.toMatchObject({ status: 400, fieldErrors: { date: expect.any(String) } })
    const after = await amenitiesApi.addBlackout(hall.id, { date: inDays(20), reason: 'Society function' })
    expect(after.blackoutDates).toContainEqual({ date: inDays(20), reason: 'Society function' })
    await expect(amenitiesApi.addBlackout(hall.id, { date: inDays(20), reason: 'Again' })).rejects.toMatchObject({ status: 409, code: 'BLACKOUT_EXISTS' })
    expect((await amenitiesApi.removeBlackout(hall.id, inDays(20))).blackoutDates.some((b) => b.date === inDays(20))).toBe(false)
  })
})

describe('booking queue', () => {
  it('lists pending bookings oldest request first, filtered by amenity and dates on the server', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const pending = (await bookingsApi.list({ status: 'PENDING' })).content
    expect(pending.every((b) => b.status === 'PENDING')).toBe(true)
    expect(pending.map((b) => b.createdAt)).toEqual([...pending.map((b) => b.createdAt)].sort())
    const hall = amenity('Clubhouse hall')
    const filtered = (await bookingsApi.list({ amenityId: hall.id, from: inDays(3), to: inDays(5) })).content
    expect(filtered.length).toBeGreaterThan(0)
    expect(filtered.every((b) => b.amenity.id === hall.id && b.date >= inDays(3) && b.date <= inDays(5))).toBe(true)
  })

  it('guards against double-booking: the second approval of a full slot is refused', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const hall = amenity('Clubhouse hall')
    const [first, second] = db.amenities.bookings.filter((b) => b.amenityId === hall.id && b.date === inDays(3) && b.startTime === '17:00' && b.status === 'PENDING')
    const approved = await bookingsApi.approve(first.id)
    expect(approved).toMatchObject({ status: 'APPROVED', slot: { approved: 1, capacity: 1 } })
    expect(approved.decidedBy).not.toBeNull()
    await expect(bookingsApi.approve(second.id)).rejects.toMatchObject({ status: 409, code: 'SLOT_FULL' })
    expect((await bookingsApi.get(second.id)).status).toBe('PENDING')
    await expect(bookingsApi.approve(first.id)).rejects.toMatchObject({ status: 409, code: 'BOOKING_NOT_PENDING' })
  })

  it('needs a reason to reject, and refuses approval on a deactivated amenity', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const pool = amenity('Swimming pool')
    const request = db.amenities.bookings.find((b) => b.amenityId === pool.id && b.status === 'PENDING')!
    await expect(bookingsApi.reject(request.id, { reason: '' })).rejects.toMatchObject({ status: 400, fieldErrors: { reason: expect.any(String) } })
    await amenitiesApi.setStatus(pool.id, { status: 'INACTIVE' })
    await expect(bookingsApi.approve(request.id)).rejects.toMatchObject({ status: 409, code: 'AMENITY_INACTIVE' })
    const rejected = await bookingsApi.reject(request.id, { reason: 'Pool closed for the season' })
    expect(rejected).toMatchObject({ status: 'REJECTED', rejectionReason: 'Pool closed for the season' })
  })
})
