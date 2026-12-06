// DEVELOPMENT ONLY. Mock state for amenity booking (contract proposed in docs/contracts/amenities.md).

import type { BlackoutDate, BookingStatus, DayOfWeek } from '@/features/amenities/types'
import type { ActiveStatus } from '@/types/api'

export interface AmenityRow {
  id: string
  societyId: string
  name: string
  description: string | null
  capacity: number
  openDays: DayOfWeek[]
  openTime: string
  closeTime: string
  slotMinutes: number
  advanceBookingDays: number
  /** Decimal string with 2 places, null = free. */
  chargeAmount: string | null
  requiresApproval: boolean
  status: ActiveStatus
  blackoutDates: BlackoutDate[]
  createdAt: string
  updatedAt: string
}

export interface BookingRow {
  id: string
  societyId: string
  amenityId: string
  flatId: string
  bookedByUserId: string
  date: string
  startTime: string
  endTime: string
  guests: number
  note: string | null
  status: BookingStatus
  chargeAmount: string | null
  decidedByName: string | null
  decidedAt: string | null
  rejectionReason: string | null
  createdAt: string
}

export interface AmenitiesState {
  amenities: AmenityRow[]
  bookings: BookingRow[]
}

export function emptyAmenitiesState(): AmenitiesState {
  return { amenities: [], bookings: [] }
}
