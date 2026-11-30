import { z } from 'zod'
import { minutesOf, SLOT_LENGTHS } from './slots'
import type { AmenityRequest, DayOfWeek } from './types'

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/
const AMOUNT_RE = /^\d{1,8}(\.\d{1,2})?$/
const intIn = (min: number, max: number, label: string) =>
  z.string().trim().regex(/^\d+$/, `Enter a whole number`).refine((v) => Number(v) >= min && Number(v) <= max, `${label} must be ${min}–${max}`)

/** Amenity form (docs/contracts/amenities.md § Amenity). Numbers are typed as text and converted on submit. */
export const amenitySchema = z
  .object({
    name: z.string().trim().min(2, 'At least 2 characters').max(60, 'At most 60 characters'),
    description: z.string().trim().max(300, 'At most 300 characters'),
    capacity: intIn(1, 500, 'Capacity'),
    openDays: z.array(z.enum(['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'])).min(1, 'Choose at least one day'),
    openTime: z.string().regex(TIME_RE, 'Use HH:MM'),
    closeTime: z.string().regex(TIME_RE, 'Use HH:MM'),
    slotMinutes: z.string().refine((v) => (SLOT_LENGTHS as readonly number[]).includes(Number(v)), 'Choose a slot length'),
    advanceBookingDays: intIn(1, 180, 'Booking window'),
    charge: z.string().trim().refine((v) => v === '' || AMOUNT_RE.test(v), 'Use a number with up to 2 decimals, e.g. 500 or 499.50'),
    requiresApproval: z.boolean(),
  })
  .refine((v) => !TIME_RE.test(v.openTime) || !TIME_RE.test(v.closeTime) || minutesOf(v.openTime) < minutesOf(v.closeTime), { message: 'Must be after opening time', path: ['closeTime'] })
  .refine((v) => !TIME_RE.test(v.openTime) || !TIME_RE.test(v.closeTime) || minutesOf(v.closeTime) - minutesOf(v.openTime) >= Number(v.slotMinutes), {
    message: 'Longer than the opening hours',
    path: ['slotMinutes'],
  })

export type AmenityForm = z.input<typeof amenitySchema>

export function toAmenityRequest(v: AmenityForm): AmenityRequest {
  return {
    name: v.name.trim(),
    description: v.description.trim() || null,
    capacity: Number(v.capacity),
    openDays: v.openDays as DayOfWeek[],
    openTime: v.openTime,
    closeTime: v.closeTime,
    slotMinutes: Number(v.slotMinutes),
    advanceBookingDays: Number(v.advanceBookingDays),
    chargeAmount: v.charge.trim() || null,
    requiresApproval: v.requiresApproval,
  }
}

export const blackoutSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose a date'),
  reason: z.string().trim().min(1, 'Give a reason').max(100, 'At most 100 characters'),
})
export type BlackoutForm = z.input<typeof blackoutSchema>
