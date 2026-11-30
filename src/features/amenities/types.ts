import type { ActiveStatus, FlatRef, Instant, LocalDate, LocalTime, Money, PageQuery, StatusRequest, UUID } from '@/types/api'

/**
 * Amenity booking. PROPOSED contract written by the dashboard team: docs/contracts/amenities.md.
 * Neither the backend nor the Flutter app has it yet; the dashboard runs on the mock only.
 */

export type DayOfWeek = 'MONDAY' | 'TUESDAY' | 'WEDNESDAY' | 'THURSDAY' | 'FRIDAY' | 'SATURDAY' | 'SUNDAY'

export interface BlackoutDate {
  date: LocalDate
  reason: string
}

export interface Amenity {
  id: UUID
  name: string
  description: string | null
  /** Bookings one slot can hold at once (1 = exclusive use). */
  capacity: number
  openDays: DayOfWeek[]
  openTime: LocalTime
  closeTime: LocalTime
  slotMinutes: number
  advanceBookingDays: number
  /** Per slot; null = free. */
  charge: Money | null
  requiresApproval: boolean
  status: ActiveStatus
  blackoutDates: BlackoutDate[]
  upcomingBookings: number
  totalBookings: number
  createdAt: Instant
  updatedAt: Instant
}

export interface AmenityRequest {
  name: string
  description: string | null
  capacity: number
  openDays: DayOfWeek[]
  openTime: LocalTime
  closeTime: LocalTime
  slotMinutes: number
  advanceBookingDays: number
  /** Decimal string ("1500" or "1500.50"), null = free. The server returns it as Money. */
  chargeAmount: string | null
  requiresApproval: boolean
}

export interface AmenityListQuery extends PageQuery {
  status?: ActiveStatus
}

export type AmenityStatusRequest = StatusRequest

export interface AmenitySlot {
  startTime: LocalTime
  endTime: LocalTime
  approved: number
  pending: number
  capacity: number
  available: boolean
}

export type BookingStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED'

export interface AmenityBooking {
  id: UUID
  amenity: { id: UUID; name: string }
  flat: FlatRef
  bookedBy: { name: string; mobile: string | null }
  date: LocalDate
  startTime: LocalTime
  endTime: LocalTime
  guests: number
  note: string | null
  status: BookingStatus
  charge: Money | null
  /** Live occupancy of this date and time. */
  slot: { approved: number; capacity: number }
  decidedBy: string | null
  decidedAt: Instant | null
  rejectionReason: string | null
  createdAt: Instant
}

export interface BookingListQuery extends PageQuery {
  status?: BookingStatus
  amenityId?: string
  from?: LocalDate
  to?: LocalDate
}

export interface RejectBookingRequest {
  reason: string
}
