// DEVELOPMENT ONLY. Fictional amenities and bookings. Greenwood gets every case the admin screens handle:
// - Clubhouse hall (exclusive): two PENDING requests for the same slot (approve one → the other is SLOT_FULL), a
//   PENDING request for a slot that is already taken, approved / rejected / cancelled / past bookings.
// - Gym (shared, no approval), Swimming pool (closed Mondays, a blackout date), Party lawn (INACTIVE with history),
//   Tennis court (never booked, so it can be deleted).
// Lakeview gets one amenity and one pending booking (tenant isolation). Dates are relative to the seed day.

import { dayOfWeek } from '@/features/amenities/slots'
import type { DayOfWeek } from '@/features/amenities/types'
import { toLocalDateString } from '@/utils/format'
import type { AmenityRow, BookingRow } from './amenitiesDb'
import type { MockDb } from './db'
import { createRandom } from './prng'

const EVERY_DAY: DayOfWeek[] = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY']

export function seedAmenities(db: MockDb, now: Date) {
  const rnd = createRandom(20261203)
  const created = new Date(now.getTime() - 120 * 86_400_000).toISOString()
  const day = (offset: number) => {
    const d = new Date(now)
    d.setDate(d.getDate() + offset)
    return toLocalDateString(d)
  }
  const ago = (hours: number) => new Date(now.getTime() - hours * 3_600_000).toISOString()

  for (const code of ['GREENWOOD', 'LAKEVIEW']) {
    const society = db.societies.find((s) => s.code === code)
    if (!society) continue
    const residents = db.residencies.filter((r) => r.societyId === society.id && r.status === 'ACTIVE')
    if (!residents.length) continue
    const admin = db.users.find((u) => u.id === db.memberships.find((m) => m.societyId === society.id && m.role === 'SOCIETY_ADMIN')?.userId)?.name ?? 'Society office'

    const amenity = (o: Partial<AmenityRow> & Pick<AmenityRow, 'name'>): AmenityRow => {
      const row: AmenityRow = {
        id: rnd.uuid(), societyId: society.id, description: null, capacity: 1, openDays: EVERY_DAY, openTime: '06:00', closeTime: '22:00', slotMinutes: 60,
        advanceBookingDays: 30, chargeAmount: null, requiresApproval: true, status: 'ACTIVE', blackoutDates: [], createdAt: created, updatedAt: created, ...o,
      }
      db.amenities.amenities.push(row)
      return row
    }
    let n = 0
    const booking = (a: AmenityRow, date: string, startTime: string, o: Partial<BookingRow> = {}): BookingRow => {
      const r = residents[(n += 3) % residents.length]
      const [h, m] = startTime.split(':').map(Number)
      const end = h * 60 + m + a.slotMinutes
      const row: BookingRow = {
        id: rnd.uuid(), societyId: society.id, amenityId: a.id, flatId: r.flatId, bookedByUserId: r.userId, date, startTime,
        endTime: `${String(Math.floor(end / 60)).padStart(2, '0')}:${String(end % 60).padStart(2, '0')}`,
        guests: a.capacity === 1 ? rnd.int(15, 70) : rnd.int(1, 3), note: null, status: 'PENDING', chargeAmount: a.chargeAmount,
        decidedByName: null, decidedAt: null, rejectionReason: null, createdAt: ago(rnd.int(2, 72)), ...o,
      }
      if (row.status === 'APPROVED' || row.status === 'REJECTED') Object.assign(row, { decidedByName: row.decidedByName ?? admin, decidedAt: row.decidedAt ?? ago(1) })
      db.amenities.bookings.push(row)
      return row
    }

    if (code === 'LAKEVIEW') {
      const gym = amenity({ name: 'Fitness centre', capacity: 10, openTime: '05:00', closeTime: '23:00', advanceBookingDays: 7 })
      booking(gym, day(2), '07:00', { note: 'Personal trainer session' })
      continue
    }

    const hall = amenity({ name: 'Clubhouse hall', description: 'Air-conditioned hall for up to 80 guests', openTime: '09:00', closeTime: '22:00', slotMinutes: 120, chargeAmount: '1500.00' })
    booking(hall, day(3), '17:00', { note: 'Birthday party', createdAt: ago(30) })
    booking(hall, day(3), '17:00', { note: 'Kitty party', createdAt: ago(20) })
    booking(hall, day(5), '11:00', { status: 'APPROVED', note: 'Satyanarayan puja' })
    booking(hall, day(5), '11:00', { note: 'Anniversary lunch' }) // that slot is already taken
    booking(hall, day(8), '19:00', { status: 'REJECTED', rejectionReason: 'Hall reserved for the society AGM that evening' })
    booking(hall, day(6), '15:00', { status: 'CANCELLED', note: 'Plans changed' })
    booking(hall, day(-10), '19:00', { status: 'APPROVED', note: 'Farewell dinner' })

    const gym = amenity({ name: 'Gym', description: 'Cardio and weights', capacity: 15, openTime: '05:00', closeTime: '23:00', advanceBookingDays: 7, requiresApproval: false })
    for (let i = 0; i < 3; i++) booking(gym, day(1), '07:00', { status: 'APPROVED' })

    const pool = amenity({
      name: 'Swimming pool', capacity: 20, openDays: EVERY_DAY.filter((d) => d !== 'MONDAY'), openTime: '06:00', closeTime: '20:00',
      advanceBookingDays: 14, chargeAmount: '100.00', blackoutDates: [{ date: day(9), reason: 'Pool cleaning and maintenance' }],
    })
    // Closed on Mondays: move the request a day if needed.
    booking(pool, dayOfWeek(day(2)) === 'MONDAY' ? day(3) : day(2), '17:00', { guests: 3, note: 'Swimming lessons for kids' })

    const lawn = amenity({ name: 'Party lawn', openDays: ['FRIDAY', 'SATURDAY', 'SUNDAY'], openTime: '16:00', closeTime: '22:00', slotMinutes: 180, advanceBookingDays: 60, chargeAmount: '5000.00', status: 'INACTIVE', description: 'Closed for re-turfing' })
    booking(lawn, day(-40), '16:00', { status: 'APPROVED', note: 'Wedding sangeet' })
    booking(lawn, day(-25), '19:00', { status: 'APPROVED' })

    amenity({ name: 'Tennis court', openTime: '06:00', closeTime: '21:00', advanceBookingDays: 7, requiresApproval: false })
  }
}
