import { z } from 'zod'
import { localDateTimeToIso } from './time'

/** Same limits as the backend records (jakarta.validation). The backend validates again on every request. */

const CODE_RE = /^[A-Za-z0-9-]{1,20}$/
const AMOUNT_RE = /^\d{1,10}(\.\d{1,2})?$/
const vehicleType = z.enum(['CAR', 'BIKE', 'SCOOTER', 'OTHER'])
const usage = z.enum(['RESIDENT', 'VISITOR', 'PAID', 'SOCIETY', 'STAFF', 'SERVICE', 'EMERGENCY', 'COMMON', 'RESERVED'])
const text = (max: number) => z.string().trim().max(max, `At most ${max} characters`)
const amount = (label: string) => z.string().trim().min(1, `Enter the ${label}`).regex(AMOUNT_RE, 'Use a number with up to 2 decimals, e.g. 30 or 30.50')
const optionalAmount = z.string().trim().refine((v) => v === '' || AMOUNT_RE.test(v), 'Use a number with up to 2 decimals')
const optionalInt = (min: number, max: number) =>
  z.string().trim().refine((v) => v === '' || (/^\d+$/.test(v) && Number(v) >= min && Number(v) <= max), `Enter a whole number from ${min} to ${max}`)
/** `datetime-local` value ("2026-11-14T18:30") or empty. */
const dateTime = z.string().refine((v) => v === '' || !Number.isNaN(Date.parse(v)), 'Enter a valid date and time')

const after = (from: string, until: string) => !from || !until || Date.parse(until) > Date.parse(from)

// ---------------------------------------------------------------- vehicles

/** VehicleDtos.CreateVehicleRequest (admins: any category, approved immediately). */
export const vehicleSchema = z
  .object({
    registrationNumber: z.string().trim().min(1, 'Enter the vehicle number').max(20, 'At most 20 characters'),
    vehicleType,
    category: z.enum(['RESIDENT', 'VISITOR', 'PAID', 'SOCIETY', 'STAFF', 'SERVICE', 'EMERGENCY']),
    flatId: z.string(),
    ownerName: text(80),
    make: text(40),
    model: text(40),
    color: text(30),
    numberFormat: z.enum(['', 'INDIA', 'GENERIC']),
  })
  .refine((v) => v.category !== 'RESIDENT' || !!v.flatId, { message: 'Select the flat this vehicle belongs to', path: ['flatId'] })
  .refine((v) => v.category === 'RESIDENT' || !!v.ownerName || !!v.flatId, { message: 'Enter who uses the vehicle (e.g. Society maintenance team)', path: ['ownerName'] })
export type VehicleForm = z.infer<typeof vehicleSchema>

/** VehicleDtos.UpdateVehicleRequest */
export const editVehicleSchema = z.object({
  registrationNumber: z.string().trim().min(1, 'Enter the vehicle number').max(20, 'At most 20 characters'),
  vehicleType,
  ownerName: text(80),
  make: text(40),
  model: text(40),
  color: text(30),
})
export type EditVehicleForm = z.infer<typeof editVehicleSchema>

// ---------------------------------------------------------------- areas & slots

/** ParkingDtos.CreateAreaRequest / UpdateAreaRequest */
export const areaSchema = z.object({
  code: z.string().trim().regex(CODE_RE, 'Code: 1-20 letters, digits or hyphens'),
  name: z.string().trim().min(1, 'Area name is required').max(60, 'At most 60 characters'),
  level: text(20),
  description: text(300),
  usage,
  vehicleTypes: z.array(vehicleType).min(1, 'Choose at least one vehicle type'),
})
export type AreaForm = z.infer<typeof areaSchema>

/** ParkingDtos.CreateSlotRequest / UpdateSlotRequest */
export const slotSchema = z.object({
  areaId: z.string().min(1, 'Select an area'),
  number: z.string().trim().regex(CODE_RE, 'Slot number: 1-20 letters, digits or hyphens'),
  vehicleType,
  usage: z.union([usage, z.literal('')]),
  notes: text(200),
})
export type SlotForm = z.infer<typeof slotSchema>

/** ParkingDtos.BulkCreateSlotsRequest — at most 500 slots per call. */
export const bulkSlotsSchema = z
  .object({
    areaId: z.string().min(1, 'Select an area'),
    prefix: z.string().trim().regex(/^[A-Za-z0-9-]{0,10}$/, 'Up to 10 letters, digits or hyphens'),
    from: z.number({ message: 'Enter a number' }).int().min(0).max(9999),
    to: z.number({ message: 'Enter a number' }).int().min(0).max(9999),
    padding: z.number({ message: 'Enter 1-4' }).int().min(1, 'At least 1').max(4, 'At most 4'),
    vehicleType,
    usage: z.union([usage, z.literal('')]),
  })
  .refine((v) => v.to >= v.from, { message: 'Must not be lower than the first number', path: ['to'] })
  .refine((v) => v.to - v.from < 500, { message: 'Create at most 500 slots at a time', path: ['to'] })
export type BulkSlotsForm = z.infer<typeof bulkSlotsSchema>

export function previewSlotNumbers(prefix: string, from: number, to: number, padding: number) {
  if (!Number.isFinite(from) || !Number.isFinite(to) || to < from) return []
  const make = (n: number) => `${prefix}${String(n).padStart(padding || 1, '0')}`.toUpperCase()
  return to - from <= 2 ? Array.from({ length: to - from + 1 }, (_, i) => make(from + i)) : [make(from), make(from + 1), '…', make(to)]
}

// ---------------------------------------------------------------- allocations & permits

/** ParkingDtos.CreateAllocationRequest */
export const allocationSchema = z
  .object({
    allocationType: z.enum(['PERMANENT', 'TEMPORARY', 'VISITOR', 'PAID', 'SOCIETY']),
    slotId: z.string().min(1, 'Choose a slot'),
    flatId: z.string(),
    vehicleId: z.string(),
    validFrom: dateTime,
    validUntil: dateTime,
    notes: text(300),
    issuePermit: z.boolean(),
  })
  .refine((v) => !['PERMANENT', 'TEMPORARY'].includes(v.allocationType) || !!v.flatId || !!v.vehicleId, { message: 'Resident allocations belong to a flat', path: ['flatId'] })
  .refine((v) => v.allocationType !== 'TEMPORARY' || !!v.validUntil, { message: 'Temporary allocations need an end date', path: ['validUntil'] })
  .refine((v) => after(v.validFrom || new Date().toISOString(), v.validUntil), { message: 'The end must be after the start', path: ['validUntil'] })
export type AllocationForm = z.infer<typeof allocationSchema>

/** ParkingDtos.IssuePermitRequest (PAID_MONTHLY permits come from requests). */
export const permitSchema = z
  .object({
    type: z.enum(['RESIDENT', 'TEMPORARY', 'VISITOR', 'SOCIETY', 'STAFF', 'SERVICE', 'EMERGENCY']),
    source: z.enum(['REGISTERED', 'NUMBER']),
    vehicleId: z.string(),
    vehicleNumber: z.string().trim().max(20, 'At most 20 characters'),
    vehicleType: z.union([vehicleType, z.literal('')]),
    flatId: z.string(),
    holderName: text(80),
    validFrom: dateTime,
    validUntil: dateTime,
    conditions: z.string().refine((v) => v.split('\n').filter((l) => l.trim()).length <= 10, 'At most 10 conditions').refine((v) => v.split('\n').every((l) => l.length <= 200), 'Each condition: at most 200 characters'),
  })
  .refine((v) => v.source !== 'REGISTERED' || !!v.vehicleId, { message: 'Choose a registered vehicle', path: ['vehicleId'] })
  .refine((v) => v.source !== 'NUMBER' || !!v.vehicleNumber, { message: 'Enter the vehicle number', path: ['vehicleNumber'] })
  .refine((v) => v.source !== 'NUMBER' || !!v.vehicleType, { message: 'Choose the vehicle type', path: ['vehicleType'] })
  .refine((v) => !['TEMPORARY', 'VISITOR'].includes(v.type) || !!v.validUntil, { message: 'This permit needs an end date', path: ['validUntil'] })
  .refine((v) => after(v.validFrom || new Date().toISOString(), v.validUntil), { message: 'The end must be after the start', path: ['validUntil'] })
export type PermitForm = z.infer<typeof permitSchema>

// ---------------------------------------------------------------- rates

/** PaymentDtos.CreateRateRequest. Amounts stay decimal strings (the backend takes BigDecimal). */
export const rateSchema = z
  .object({
    code: z.string().trim().regex(/^[A-Za-z0-9-]{2,30}$/, 'Code: 2-30 letters, digits or hyphens'),
    name: z.string().trim().min(1, 'Name is required').max(80, 'At most 80 characters'),
    description: text(300),
    areaId: z.string(),
    vehicleType: z.union([vehicleType, z.literal('')]),
    appliesTo: z.enum(['VISITOR', 'RESIDENT', 'PUBLIC', 'ALL']),
    billingUnit: z.enum(['HOURLY', 'DAILY', 'MONTHLY']),
    amount: amount('base rate'),
    freeMinutes: optionalInt(0, 10080),
    gracePeriodMinutes: optionalInt(0, 240),
    maxPerDay: optionalAmount,
    overstayHourlyRate: optionalAmount,
    taxPercent: z.string().trim().refine((v) => v === '' || (/^\d{1,3}(\.\d{1,2})?$/.test(v) && Number(v) <= 100), 'Enter a percentage from 0 to 100'),
    taxLabel: text(30),
    effectiveFrom: dateTime,
    effectiveUntil: dateTime,
  })
  .refine((v) => !v.maxPerDay || v.billingUnit === 'HOURLY', { message: 'A daily cap applies to hourly rates only', path: ['maxPerDay'] })
  .refine((v) => after(v.effectiveFrom, v.effectiveUntil), { message: 'The end must be after the start', path: ['effectiveUntil'] })
export type RateForm = z.infer<typeof rateSchema>

// ---------------------------------------------------------------- payments

/** PaymentDtos.ManualPaymentRequest — no amount field: the server records its outstanding amount. */
export const manualPaymentSchema = z.object({
  method: z.enum(['CASH', 'UPI_AT_GATE', 'CARD_AT_GATE', 'UPI', 'BANK_TRANSFER'], { message: 'Choose how the payment was received' }),
  reference: text(100),
  payerName: text(80),
  notes: text(200),
  confirm: z.boolean(),
})
export type ManualPaymentForm = z.infer<typeof manualPaymentSchema>

// ---------------------------------------------------------------- settings

/** ParkingDtos.ParkingSettingsRequest — every field (full replacement). */
export const settingsSchema = z.object({
  visitorParkingEnabled: z.boolean(),
  visitorParkingAutoApprove: z.boolean(),
  maxVisitorParkingHours: z.number({ message: 'Enter a number' }).int().min(1, 'At least 1 hour').max(168, 'At most 168 hours'),
  paidParkingEnabled: z.boolean(),
  externalPaidParkingAllowed: z.boolean(),
  freeGraceMinutes: z.number({ message: 'Enter a number' }).int().min(0).max(240, 'At most 240 minutes'),
  maxVehiclesPerFlat: z.number({ message: 'Enter a number' }).int().min(1, 'At least 1').max(20, 'At most 20'),
  maxTemporaryPermitDays: z.number({ message: 'Enter a number' }).int().min(1, 'At least 1 day').max(365, 'At most 365 days'),
  residentEntryRequiresPermit: z.boolean(),
  paymentRequiredBeforeExit: z.boolean(),
  emergencyOverrideAllowed: z.boolean(),
  vehicleNumberFormat: z.enum(['INDIA', 'GENERIC']),
  allowedVehicleTypes: z.array(vehicleType),
  acceptedPaymentMethods: z.array(z.enum(['CASH', 'UPI_AT_GATE', 'CARD_AT_GATE', 'UPI', 'BANK_TRANSFER'])),
  currency: z.string().trim().regex(/^[A-Z]{3}$/, 'Use an ISO 4217 currency code such as INR'),
  rules: z
    .string()
    .refine((v) => v.split('\n').filter((l) => l.trim()).length <= 30, 'At most 30 rules')
    .refine((v) => v.split('\n').every((l) => l.trim().length <= 200), 'Each rule: at most 200 characters'),
})
export type SettingsForm = z.infer<typeof settingsSchema>

/** Form helpers shared by the dialogs. */
export const toIsoOrNull = (value: string) => (value ? localDateTimeToIso(value) : null)
export const orNull = (value: string) => (value.trim() === '' ? null : value.trim())
export const lines = (value: string) =>
  value
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
