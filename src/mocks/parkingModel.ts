// DEVELOPMENT ONLY. Parking rules and DTO mapping for the mock API, mirroring the backend services
// (ParkingInventoryService.SlotState, ParkingRefLoader, PricingCalculator, ParkingChargeService).
// In mock mode this file plays the server: the React pages never compute prices themselves.

import type {
  Allocation,
  AreaRef,
  Charges,
  Money,
  ParkingArea,
  ParkingRequest,
  ParkingSession,
  ParkingSlot,
  ParkingUsage,
  Payment,
  PaymentMethod,
  Permit,
  PermitRef,
  Quote,
  Rate,
  Receipt,
  SlotRef,
  SlotStatus,
  Vehicle,
  VehicleCategory,
  VehicleRef,
  VehicleType,
} from '@/features/parking/types'
import type { TimelineEvent } from '@/types/api'
import { flatRef, gateRef } from './context'
import type { MockDb } from './db'
import { fail } from './http'
import type { AllocationRow, AreaRow, ParkingSettingsRow, PaymentRow, PermitRow, RateRow, ReceiptRow, RequestRow, SessionRow, SlotRow, VehicleRow } from './parkingDb'
import { newId } from './prng'

export const MANUAL_METHODS: PaymentMethod[] = ['CASH', 'UPI_AT_GATE', 'CARD_AT_GATE', 'UPI', 'BANK_TRANSFER']
export const ALL_TYPES: VehicleType[] = ['CAR', 'BIKE', 'SCOOTER', 'OTHER']
const FAR_FUTURE = Date.parse('9999-12-31T00:00:00Z')

// ---------------------------------------------------------------- settings

export function defaultSettings(societyId: string): ParkingSettingsRow {
  return {
    societyId,
    visitorParkingEnabled: true,
    visitorParkingAutoApprove: false,
    maxVisitorParkingHours: 12,
    paidParkingEnabled: false,
    externalPaidParkingAllowed: false,
    freeGraceMinutes: 15,
    maxVehiclesPerFlat: 4,
    maxTemporaryPermitDays: 30,
    residentEntryRequiresPermit: true,
    paymentRequiredBeforeExit: true,
    emergencyOverrideAllowed: false,
    vehicleNumberFormat: 'INDIA',
    allowedVehicleTypes: [],
    acceptedPaymentMethods: [],
    currency: 'INR',
    rules: ['Park only in your allotted slot.', 'Visitor vehicles need a valid visitor parking pass.'],
    updatedAt: null,
  }
}

/** ParkingSettingsStore.settingsFor: the stored row or the defaults (never writes). */
export function settingsOf(db: MockDb, societyId: string): ParkingSettingsRow {
  return db.parking.settings.find((s) => s.societyId === societyId) ?? defaultSettings(societyId)
}

export function allowedTypes(s: ParkingSettingsRow): VehicleType[] {
  return s.allowedVehicleTypes.length ? [...s.allowedVehicleTypes] : [...ALL_TYPES]
}

export function acceptedMethods(s: ParkingSettingsRow): PaymentMethod[] {
  return s.acceptedPaymentMethods.length ? [...s.acceptedPaymentMethods] : [...MANUAL_METHODS]
}

// ---------------------------------------------------------------- money & numbers

export function money(paise: number | null | undefined, currency: string): Money | null {
  if (paise === null || paise === undefined) return null
  return { amount: (paise / 100).toFixed(2), currency }
}

export function moneyOrZero(paise: number | null | undefined, currency: string): Money {
  return money(paise ?? 0, currency)!
}

export function formatPaise(paise: number, currency: string) {
  const value = (paise / 100).toFixed(2)
  return currency === 'INR' ? `₹${value}` : `${currency} ${value}`
}

/** "30.00" / 30 → 3000. Throws a field error for anything that is not a non-negative amount with ≤ 2 decimals. */
export function toPaise(value: unknown, field: string): number {
  const s = typeof value === 'number' ? String(value) : typeof value === 'string' ? value.trim() : ''
  if (!/^\d{1,10}(\.\d{1,2})?$/.test(s)) throw fail.field('VALIDATION_FAILED', field, 'Enter an amount with up to 2 decimals')
  return Math.round(Number(s) * 100)
}

/** VehicleNumbers.normalize: upper case, letters and digits only. */
export function normalizeNumber(raw: unknown): string {
  return String(raw ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '')
}

export function validNumber(number: string, format: 'INDIA' | 'GENERIC'): boolean {
  if (format === 'GENERIC') return /^[A-Z0-9]{4,13}$/.test(number)
  return /^[A-Z]{2}\d{1,2}[A-Z]{0,3}\d{4}$/.test(number) || /^\d{2}BH\d{4}[A-Z]{1,2}$/.test(number)
}

export function societyCode(db: MockDb, societyId: string) {
  return db.societies.find((s) => s.id === societyId)?.code ?? 'SOCIETY'
}

export function nextNumber(db: MockDb, societyId: string, kind: string, start = 1000): number {
  const key = `${societyId}:${kind}`
  const next = (db.parking.counters[key] ?? start) + 1
  db.parking.counters[key] = next
  return next
}

const PERMIT_CODES: Record<PermitRow['type'], string> = {
  RESIDENT: 'RES',
  TEMPORARY: 'TMP',
  VISITOR: 'VIS',
  PAID_MONTHLY: 'PAY',
  SOCIETY: 'SOC',
  STAFF: 'STF',
  SERVICE: 'SRV',
  EMERGENCY: 'EMG',
}

/** "GREENWOOD-RES-1001" (ParkingSupport.permitNumber). */
export function permitNumber(db: MockDb, societyId: string, type: PermitRow['type']) {
  return `${societyCode(db, societyId)}-${PERMIT_CODES[type]}-${nextNumber(db, societyId, 'permit')}`
}

/** "GREENWOOD-PR-1001" */
export function requestNumber(db: MockDb, societyId: string) {
  return `${societyCode(db, societyId)}-PR-${nextNumber(db, societyId, 'request')}`
}

// ---------------------------------------------------------------- vehicle types & usages

/** VehicleType.accepts: two-wheelers share two-wheeler slots. */
export function accepts(slotType: VehicleType): VehicleType[] {
  return slotType === 'BIKE' || slotType === 'SCOOTER' ? ['BIKE', 'SCOOTER'] : [slotType]
}

export function fits(vehicleType: VehicleType, slotOrRateType: VehicleType | null | undefined) {
  return !slotOrRateType || accepts(slotOrRateType).includes(vehicleType)
}

/** ParkingUsage.servingCategory */
export function servingCategory(category: VehicleCategory): ParkingUsage[] {
  switch (category) {
    case 'RESIDENT':
      return ['RESIDENT', 'COMMON']
    case 'VISITOR':
      return ['VISITOR', 'COMMON']
    case 'PAID':
      return ['PAID', 'COMMON']
    case 'SOCIETY':
      return ['SOCIETY', 'RESERVED']
    case 'STAFF':
      return ['STAFF', 'RESERVED']
    case 'SERVICE':
      return ['SERVICE', 'RESERVED']
    case 'EMERGENCY':
      return ['EMERGENCY', 'RESERVED']
  }
}

/** ParkingUsage.servedBy */
export function servedBy(usage: ParkingUsage): ParkingUsage[] {
  switch (usage) {
    case 'RESIDENT':
    case 'VISITOR':
    case 'PAID':
      return [usage, 'COMMON']
    case 'SOCIETY':
    case 'STAFF':
    case 'SERVICE':
    case 'EMERGENCY':
      return [usage, 'RESERVED']
    default:
      return [usage]
  }
}

// ---------------------------------------------------------------- time windows

export function overlaps(aFrom: string, aUntil: string | null, bFrom: string, bUntil: string | null) {
  const af = Date.parse(aFrom)
  const au = aUntil ? Date.parse(aUntil) : FAR_FUTURE
  const bf = Date.parse(bFrom)
  const bu = bUntil ? Date.parse(bUntil) : FAR_FUTURE
  return af < bu && bf < au
}

export const isLive = (a: AllocationRow) => a.status === 'ACTIVE' || a.status === 'PENDING' || a.status === 'SUSPENDED'
const STATUS_ORDER = ['ACTIVE', 'PENDING', 'SUSPENDED', 'EXPIRED', 'REVOKED']

// ---------------------------------------------------------------- slot state

export interface SlotState {
  slot: SlotRow
  area: AreaRow | undefined
  allocation: AllocationRow | undefined
  session: SessionRow | undefined
  blocked: boolean
  occupied: boolean
  allocated: boolean
  reserved: boolean
  status: SlotStatus
}

/** ParkingInventoryService.statesOf: allocation covering now, active session, operational status. */
export function slotState(db: MockDb, slot: SlotRow, now = Date.now()): SlotState {
  const area = db.parking.areas.find((a) => a.id === slot.areaId)
  const nowIso = new Date(now).toISOString()
  const allocation = db.parking.allocations
    .filter((a) => a.slotId === slot.id && isLive(a) && overlaps(a.validFrom, a.validUntil, nowIso, new Date(now + 1).toISOString()))
    .sort((x, y) => STATUS_ORDER.indexOf(x.status) - STATUS_ORDER.indexOf(y.status))[0]
  const session = db.parking.sessions.find((s) => s.slotId === slot.id && s.status === 'ACTIVE')
  const blocked = slot.operationalStatus !== 'ACTIVE' || !area || area.status !== 'ACTIVE'
  const occupied = !!session
  const allocated = !!allocation
  const reserved = slot.usage === 'RESERVED' || allocated
  const status: SlotStatus = blocked ? 'BLOCKED' : occupied ? 'OCCUPIED' : reserved ? 'RESERVED' : 'AVAILABLE'
  return { slot, area, allocation, session, blocked, occupied, allocated, reserved, status }
}

export function slotCounts(states: SlotState[]) {
  const total = states.length
  const outOfService = states.filter((s) => s.blocked).length
  const allocated = states.filter((s) => s.allocated).length
  const occupied = states.filter((s) => s.occupied).length
  return {
    total,
    inService: total - outOfService,
    outOfService,
    allocated,
    unallocated: total - allocated,
    occupied,
    vacant: total - occupied,
    reserved: states.filter((s) => s.reserved).length,
    available: states.filter((s) => s.status === 'AVAILABLE').length,
  }
}

// ---------------------------------------------------------------- refs

export function areaRef(area: AreaRow | undefined): AreaRef {
  return area ? { id: area.id, name: area.name, level: area.level } : { id: '', name: 'Unknown area', level: null }
}

export function slotRef(db: MockDb, slotId: string | null): SlotRef | null {
  if (!slotId) return null
  const slot = db.parking.slots.find((s) => s.id === slotId)
  if (!slot) return null
  return { id: slot.id, number: slot.number, area: areaRef(db.parking.areas.find((a) => a.id === slot.areaId)), vehicleTypes: [...accepts(slot.vehicleType)].sort() }
}

export function vehicleRef(v: VehicleRow | undefined): VehicleRef | null {
  return v ? { id: v.id, registrationNumber: v.registrationNumber, vehicleType: v.vehicleType, make: v.make, model: v.model, color: v.color } : null
}

export function permitRef(p: PermitRow | undefined): PermitRef | null {
  return p ? { id: p.id, permitNumber: p.permitNumber, type: p.type, status: p.status, validUntil: p.validUntil } : null
}

const flatOrNull = (db: MockDb, flatId: string | null) => (flatId && db.flats.some((f) => f.id === flatId) ? flatRef(db, flatId) : null)

// ---------------------------------------------------------------- mappers

export function toArea(db: MockDb, area: AreaRow, now = Date.now()): ParkingArea {
  const states = db.parking.slots.filter((s) => s.areaId === area.id).map((s) => slotState(db, s, now))
  return {
    id: area.id,
    code: area.code,
    name: area.name,
    level: area.level,
    usage: area.usage,
    vehicleTypes: [...area.vehicleTypes].sort(),
    totalSlots: states.length,
    availableSlots: states.filter((s) => s.status === 'AVAILABLE').length,
    occupiedSlots: states.filter((s) => s.occupied).length,
    outOfServiceSlots: states.filter((s) => s.slot.operationalStatus !== 'ACTIVE').length,
    reserved: area.usage === 'RESERVED',
    notes: area.description,
    status: area.status,
    createdAt: area.createdAt,
    updatedAt: area.updatedAt,
  }
}

export function toSlot(db: MockDb, slot: SlotRow, now = Date.now()): ParkingSlot {
  const st = slotState(db, slot, now)
  const a = st.allocation
  const vehicle = a?.vehicleId ? db.parking.vehicles.find((v) => v.id === a.vehicleId) : undefined
  return {
    id: slot.id,
    number: slot.number,
    area: areaRef(st.area),
    vehicleTypes: [...accepts(slot.vehicleType)].sort(),
    vehicleType: slot.vehicleType,
    usage: slot.usage,
    status: st.status,
    operationalStatus: slot.operationalStatus,
    allocated: st.allocated,
    occupied: st.occupied,
    reserved: st.reserved,
    occupiedBy: st.session?.vehicleNumber ?? null,
    currentAllocation: a
      ? { id: a.id, allocationType: a.allocationType, status: a.status, flat: flatOrNull(db, a.flatId), vehicleNumber: vehicle?.registrationNumber ?? null, validFrom: a.validFrom, validUntil: a.validUntil }
      : null,
    outOfServiceReason: slot.outOfServiceReason,
    notes: slot.notes,
    createdAt: slot.createdAt,
    updatedAt: slot.updatedAt,
  }
}

export function liveAllocationOfVehicle(db: MockDb, vehicleId: string, now = Date.now()) {
  const nowIso = new Date(now).toISOString()
  return db.parking.allocations.find((a) => a.vehicleId === vehicleId && isLive(a) && overlaps(a.validFrom, a.validUntil, nowIso, new Date(now + 1).toISOString()))
}

export function openPermitOfVehicle(db: MockDb, vehicleId: string) {
  return db.parking.permits
    .filter((p) => p.vehicleId === vehicleId && (p.status === 'ACTIVE' || p.status === 'PENDING_PAYMENT' || p.status === 'SUSPENDED'))
    .sort((a, b) => b.validFrom.localeCompare(a.validFrom))[0]
}

export function toVehicle(db: MockDb, v: VehicleRow): Vehicle {
  const society = db.societies.find((s) => s.id === v.societyId)!
  const allocation = liveAllocationOfVehicle(db, v.id)
  return {
    id: v.id,
    registrationNumber: v.registrationNumber,
    vehicleType: v.vehicleType,
    make: v.make,
    model: v.model,
    color: v.color,
    category: v.category,
    society: { id: society.id, name: society.name, city: society.city },
    flat: flatOrNull(db, v.flatId),
    ownerName: v.ownerName,
    active: v.active,
    registration: { status: v.registrationStatus, submittedAt: v.submittedAt, reviewedAt: v.reviewedAt, reviewedBy: v.reviewedBy, remarks: v.remarks },
    assignedSlot: allocation ? slotRef(db, allocation.slotId) : null,
    activePermit: permitRef(openPermitOfVehicle(db, v.id)),
    createdAt: v.createdAt,
    updatedAt: v.updatedAt,
  }
}

export function toAllocation(db: MockDb, a: AllocationRow): Allocation {
  const permit = db.parking.permits.filter((p) => p.allocationId === a.id).sort((x, y) => y.validFrom.localeCompare(x.validFrom))[0]
  return {
    id: a.id,
    slot: slotRef(db, a.slotId)!,
    allocationType: a.allocationType,
    status: a.status,
    flat: flatOrNull(db, a.flatId),
    vehicle: vehicleRef(db.parking.vehicles.find((v) => v.id === a.vehicleId)),
    validFrom: a.validFrom,
    validUntil: a.validUntil,
    permit: permitRef(permit),
    requestId: a.requestId,
    notes: a.notes,
    endReason: a.endReason,
    createdAt: a.createdAt,
  }
}

export function toPermit(db: MockDb, p: PermitRow): Permit {
  return {
    id: p.id,
    permitNumber: p.permitNumber,
    type: p.type,
    status: p.status,
    holderName: p.holderName,
    vehicleNumber: p.vehicleNumber,
    vehicleType: p.vehicleType,
    vehicleId: p.vehicleId,
    flat: flatOrNull(db, p.flatId),
    slot: slotRef(db, p.slotId),
    area: p.areaId ? areaRef(db.parking.areas.find((a) => a.id === p.areaId)) : null,
    validFrom: p.validFrom,
    validUntil: p.validUntil,
    issuedBy: p.issuedBy,
    conditions: [...p.conditions],
    revokedAt: p.revokedAt,
    revokeReason: p.revokeReason,
  }
}

export function toRate(db: MockDb, r: RateRow): Rate {
  const currency = settingsOf(db, r.societyId).currency
  return {
    id: r.id,
    code: r.code,
    name: r.name,
    description: r.description,
    billingUnit: r.billingUnit,
    vehicleType: r.vehicleType,
    appliesTo: r.appliesTo,
    amount: moneyOrZero(r.amountPaise, currency),
    freeMinutes: r.freeMinutes,
    gracePeriodMinutes: r.gracePeriodMinutes,
    maxPerDay: money(r.maxPerDayPaise, currency),
    overstayHourlyRate: money(r.overstayHourlyPaise, currency),
    taxPercent: r.taxPercent === null ? null : r.taxPercent.toFixed(2),
    taxLabel: r.taxLabel,
    area: r.areaId ? areaRef(db.parking.areas.find((a) => a.id === r.areaId)) : null,
    effectiveFrom: r.effectiveFrom,
    effectiveUntil: r.effectiveUntil,
    active: r.active,
  }
}

/** A rate is in effect when active and inside its validity window. */
export function rateInEffect(r: RateRow, now = Date.now()) {
  return r.active && (!r.effectiveFrom || Date.parse(r.effectiveFrom) <= now) && (!r.effectiveUntil || Date.parse(r.effectiveUntil) > now)
}

// ---------------------------------------------------------------- pricing (PricingCalculator.java)

export interface ChargeLine {
  label: string
  paise: number
}

export interface Charge {
  totalMinutes: number
  billableMinutes: number
  lines: ChargeLine[]
  subtotal: number
  tax: number
  taxLabel: string | null
  total: number
}

const UNIT_MINUTES = { HOURLY: 60, DAILY: 24 * 60, MONTHLY: 30 * 24 * 60 } as const

function units(minutes: number, unitMinutes: number, grace: number) {
  if (minutes <= 0) return 0
  const full = Math.floor(minutes / unitMinutes)
  return minutes % unitMinutes > grace ? full + 1 : full
}

function ceilMinutes(from: number, until: number) {
  const seconds = Math.floor((until - from) / 1000)
  return seconds <= 0 ? 0 : Math.ceil(seconds / 60)
}

function describeMinutes(minutes: number) {
  if (minutes % 1440 === 0) return `${minutes / 1440} ${minutes === 1440 ? 'day' : 'days'}`
  if (minutes % 60 === 0) return `${minutes / 60} h`
  return `${minutes} min`
}

function unitLabel(unit: RateRow['billingUnit'], count: number) {
  if (unit === 'HOURLY') return 'h'
  if (unit === 'DAILY') return count === 1 ? 'day' : 'days'
  return count === 1 ? 'month' : 'months'
}

export function calculate(rate: RateRow, currency: string, from: number, until: number, validUntil: number | null, societyGrace: number): Charge {
  const totalMinutes = ceilMinutes(from, until)
  const lines: ChargeLine[] = []
  const finish = (billable: number): Charge => {
    const subtotal = lines.reduce((s, l) => s + l.paise, 0)
    const tax = rate.taxPercent ? Math.round((subtotal * rate.taxPercent) / 100) : 0
    const taxLabel = !rate.taxPercent ? null : (rate.taxLabel ?? `Tax ${rate.taxPercent}%`)
    return { totalMinutes, billableMinutes: billable, lines, subtotal, tax, taxLabel, total: subtotal + tax }
  }
  if (totalMinutes <= societyGrace) {
    lines.push({ label: `Within the free ${societyGrace} min grace period`, paise: 0 })
    return finish(0)
  }
  const billable = Math.max(0, totalMinutes - rate.freeMinutes)
  if (rate.freeMinutes > 0) lines.push({ label: `First ${describeMinutes(rate.freeMinutes)} free`, paise: 0 })
  if (billable > 0) {
    if (rate.billingUnit === 'HOURLY' && rate.maxPerDayPaise !== null) {
      const fullDays = Math.floor(billable / 1440)
      const remainder = billable % 1440
      const dayCharge = Math.min(rate.amountPaise * 24, rate.maxPerDayPaise)
      if (fullDays > 0) lines.push({ label: `${fullDays} ${fullDays === 1 ? 'day' : 'days'} × ${formatPaise(dayCharge, currency)} (daily cap)`, paise: dayCharge * fullDays })
      const hours = units(remainder, 60, rate.gracePeriodMinutes)
      if (hours > 0) {
        const hourly = rate.amountPaise * hours
        lines.push(
          hourly > rate.maxPerDayPaise
            ? { label: `${hours} h (capped at ${formatPaise(rate.maxPerDayPaise, currency)})`, paise: rate.maxPerDayPaise }
            : { label: `${hours} h × ${formatPaise(rate.amountPaise, currency)}`, paise: hourly },
        )
      }
    } else {
      const count = units(billable, UNIT_MINUTES[rate.billingUnit], rate.gracePeriodMinutes)
      if (count > 0) lines.push({ label: `${count} ${unitLabel(rate.billingUnit, count)} × ${formatPaise(rate.amountPaise, currency)}`, paise: rate.amountPaise * count })
    }
  }
  if (validUntil !== null && rate.overstayHourlyPaise !== null && until > validUntil) {
    const overHours = units(ceilMinutes(validUntil, until), 60, rate.gracePeriodMinutes)
    if (overHours > 0) lines.push({ label: `Overstay ${overHours} h × ${formatPaise(rate.overstayHourlyPaise, currency)}`, paise: rate.overstayHourlyPaise * overHours })
  }
  return finish(billable)
}

export function toQuote(db: MockDb, rate: RateRow, charge: Charge, opts: { from: number; until: number; alreadyPaid?: number; sessionId?: string | null; permitId?: string | null }): Quote {
  const currency = settingsOf(db, rate.societyId).currency
  const alreadyPaid = opts.alreadyPaid ?? 0
  const lines = charge.lines.map((l) => ({ label: l.label, amount: moneyOrZero(l.paise, currency) }))
  if (alreadyPaid > 0) lines.push({ label: 'Paid earlier', amount: moneyOrZero(-alreadyPaid, currency) })
  const now = Date.now()
  return {
    id: newId(),
    rate: toRate(db, rate),
    sessionId: opts.sessionId ?? null,
    permitId: opts.permitId ?? null,
    from: new Date(opts.from).toISOString(),
    until: new Date(opts.until).toISOString(),
    billableMinutes: charge.billableMinutes,
    lines,
    subtotal: moneyOrZero(charge.subtotal, currency),
    tax: moneyOrZero(charge.tax, currency),
    taxLabel: charge.taxLabel,
    alreadyPaid: moneyOrZero(alreadyPaid, currency),
    total: moneyOrZero(Math.max(0, charge.total - alreadyPaid), currency),
    calculatedAt: new Date(now).toISOString(),
    expiresAt: new Date(now + 10 * 60_000).toISOString(),
  }
}

// ---------------------------------------------------------------- sessions

export function isOverstay(db: MockDb, s: SessionRow, now = Date.now()) {
  if (s.status !== 'ACTIVE' || !s.validUntil) return false
  return Date.parse(s.validUntil) < now - settingsOf(db, s.societyId).freeGraceMinutes * 60_000
}

export interface SessionMoney {
  rate: RateRow
  due: number
  estimated: number
  paid: number
  waived: number
  outstanding: number
  charge: Charge
}

/** Charge of a paid session (rate snapshot at entry): estimate until now, or the final charge after exit. */
export function sessionMoney(db: MockDb, s: SessionRow, now = Date.now()): SessionMoney | null {
  const rate = s.rateId ? db.parking.rates.find((r) => r.id === s.rateId) : undefined
  if (!rate) return null
  const settings = settingsOf(db, s.societyId)
  const end = s.exitAt ? Date.parse(s.exitAt) : s.cancelledAt ? Date.parse(s.cancelledAt) : now
  const charge = calculate(rate, settings.currency, Date.parse(s.entryAt), end, s.validUntil ? Date.parse(s.validUntil) : null, settings.freeGraceMinutes)
  const due = s.status === 'CANCELLED' ? 0 : (s.finalPaise ?? charge.total)
  const waived = db.parking.payments.filter((p) => p.sessionId === s.id && p.status === 'WAIVED').reduce((sum, p) => sum + p.amountPaise, 0)
  return { rate, due, estimated: charge.total, paid: s.paidPaise, waived, outstanding: Math.max(0, due - s.paidPaise - waived), charge }
}

export function toCharges(db: MockDb, s: SessionRow, now = Date.now()): Charges | null {
  const m = sessionMoney(db, s, now)
  if (!m) return null
  const currency = settingsOf(db, s.societyId).currency
  const payments = db.parking.payments.filter((p) => p.sessionId === s.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const lastPaid = payments.find((p) => p.status === 'PAID')
  let paymentStatus: Charges['paymentStatus']
  if (m.due === 0) paymentStatus = 'NOT_APPLICABLE'
  else if (m.outstanding === 0) paymentStatus = m.paid === 0 && m.waived > 0 ? 'WAIVED' : 'PAID'
  else if (payments[0]?.status === 'FAILED') paymentStatus = 'FAILED'
  else paymentStatus = 'PENDING'
  const paidUntil = s.status === 'ACTIVE' && lastPaid?.paidAt ? new Date(Date.parse(lastPaid.paidAt) + Math.max(m.rate.gracePeriodMinutes, 15) * 60_000).toISOString() : null
  return {
    rate: toRate(db, m.rate),
    estimated: moneyOrZero(m.estimated, currency),
    final: s.status === 'COMPLETED' ? moneyOrZero(m.due, currency) : null,
    paymentStatus,
    paymentId: payments[0]?.id ?? null,
    paidUntil,
    paid: moneyOrZero(m.paid, currency),
    outstanding: moneyOrZero(m.outstanding, currency),
  }
}

export function sessionHistory(db: MockDb, s: SessionRow): TimelineEvent[] {
  const events: TimelineEvent[] = []
  const slot = slotRef(db, s.slotId)
  const entryGate = gateRef(db, s.entryGateId)?.name ?? 'gate'
  events.push(
    s.emergencyOverride
      ? { title: `Emergency override entry at ${entryGate}`, at: s.entryAt, actor: s.recordedBy, status: 'ACTIVE', description: s.overrideReason }
      : { title: `Entered at ${entryGate}`, at: s.entryAt, actor: s.recordedBy, status: 'ACTIVE', description: slot ? `Slot ${slot.number} · ${slot.area.name}` : null },
  )
  const currency = settingsOf(db, s.societyId).currency
  for (const p of db.parking.payments.filter((x) => x.sessionId === s.id)) {
    for (const e of p.history) {
      events.push({ title: `Payment ${e.type.toLowerCase()}`, at: e.at, actor: e.actor, status: e.status, description: [e.amountPaise !== null ? formatPaise(e.amountPaise, currency) : null, e.method, e.reason].filter(Boolean).join(' · ') || null })
    }
  }
  if (s.validUntil) {
    const limit = Date.parse(s.validUntil) + settingsOf(db, s.societyId).freeGraceMinutes * 60_000
    const end = s.exitAt ? Date.parse(s.exitAt) : Date.now()
    if (end > limit && s.status !== 'CANCELLED') events.push({ title: 'Overstay detected', at: new Date(limit).toISOString(), actor: 'System', status: 'OVERSTAY', description: 'Parked beyond the permitted time' })
  }
  if (s.exitAt) events.push({ title: `Exited at ${gateRef(db, s.exitGateId)?.name ?? 'gate'}`, at: s.exitAt, actor: s.exitRecordedBy, status: 'COMPLETED', description: null })
  if (s.cancelledAt) events.push({ title: 'Entry cancelled by the society office', at: s.cancelledAt, actor: null, status: 'CANCELLED', description: s.cancelReason })
  return events.sort((a, b) => a.at.localeCompare(b.at))
}

export function toSession(db: MockDb, s: SessionRow, withHistory: boolean, now = Date.now()): ParkingSession {
  const charges = toCharges(db, s, now)
  const settings = settingsOf(db, s.societyId)
  const outstanding = charges ? Number(charges.outstanding?.amount ?? 0) : 0
  const paidUntilOk = !!charges?.paidUntil && Date.parse(charges.paidUntil) > now
  const exitAllowed = s.status === 'ACTIVE' && (outstanding === 0 || !settings.paymentRequiredBeforeExit || paidUntilOk)
  return {
    id: s.id,
    vehicleNumber: s.vehicleNumber,
    vehicleType: s.vehicleType,
    category: s.category,
    vehicle: vehicleRef(db.parking.vehicles.find((v) => v.id === s.vehicleId)),
    visitorId: s.visitorId,
    visitorName: s.visitorName,
    flat: flatOrNull(db, s.flatId),
    slot: slotRef(db, s.slotId),
    permit: permitRef(db.parking.permits.find((p) => p.id === s.permitId)),
    entryGate: gateRef(db, s.entryGateId),
    entryAt: s.entryAt,
    exitGate: gateRef(db, s.exitGateId),
    exitAt: s.exitAt,
    validUntil: s.validUntil,
    status: isOverstay(db, s, now) ? 'OVERSTAY' : s.status,
    charges,
    exitAllowed,
    exitBlockedReason: s.status === 'ACTIVE' && !exitAllowed ? `Collect ${charges?.outstanding?.amount} ${charges?.outstanding?.currency} before exit.` : null,
    recordedBy: s.recordedBy,
    emergencyOverride: s.emergencyOverride,
    overrideReason: s.overrideReason,
    parkingRequestId: s.parkingRequestId,
    history: withHistory ? sessionHistory(db, s) : [],
  }
}

// ---------------------------------------------------------------- requests

export function requestQuote(db: MockDb, r: RequestRow): Quote | null {
  if (r.type !== 'PAID_PERMIT' || !r.rateId || !r.validFrom || !r.validUntil) return null
  const rate = db.parking.rates.find((x) => x.id === r.rateId)
  if (!rate) return null
  const from = Date.parse(r.validFrom)
  const until = Date.parse(r.validUntil)
  const charge = calculate(rate, settingsOf(db, r.societyId).currency, from, until, null, 0)
  return toQuote(db, rate, charge, { from, until, permitId: r.permitId })
}

export function toRequest(db: MockDb, r: RequestRow): ParkingRequest {
  const vehicle = db.parking.vehicles.find((v) => v.id === r.vehicleId)
  const rate = r.rateId ? db.parking.rates.find((x) => x.id === r.rateId) : undefined
  return {
    id: r.id,
    referenceNumber: r.referenceNumber,
    type: r.type,
    status: r.status,
    flat: flatOrNull(db, r.flatId),
    vehicle: vehicleRef(vehicle),
    vehicleNumber: r.vehicleNumber ?? vehicle?.registrationNumber ?? null,
    vehicleType: r.vehicleType ?? vehicle?.vehicleType ?? null,
    preferredArea: r.preferredAreaId ? areaRef(db.parking.areas.find((a) => a.id === r.preferredAreaId)) : null,
    rate: rate ? toRate(db, rate) : null,
    validFrom: r.validFrom,
    validUntil: r.validUntil,
    reason: r.reason,
    createdAt: r.createdAt,
    decidedAt: r.decidedAt,
    decidedBy: r.decidedBy,
    decisionRemarks: r.decisionRemarks,
    assignedSlot: slotRef(db, r.slotId),
    permit: permitRef(db.parking.permits.find((p) => p.id === r.permitId)),
    visitor: r.visitor ? { ...r.visitor } : null,
    quote: requestQuote(db, r),
    requestedBy: r.requestedBy,
    autoApproved: r.autoApproved,
  }
}

// ---------------------------------------------------------------- payments

export function toReceipt(db: MockDb, r: ReceiptRow): Receipt {
  const currency = settingsOf(db, r.societyId).currency
  return {
    id: r.id,
    paymentId: r.paymentId,
    receiptNumber: r.receiptNumber,
    issuedAt: r.issuedAt,
    payerName: r.payerName,
    societyName: db.societies.find((s) => s.id === r.societyId)?.name ?? '',
    vehicleNumber: r.vehicleNumber,
    lines: r.lines.map((l) => ({ label: l.label, amount: moneyOrZero(l.paise, currency) })),
    subtotal: moneyOrZero(r.subtotalPaise, currency),
    tax: moneyOrZero(r.taxPaise, currency),
    taxLabel: r.taxLabel,
    total: moneyOrZero(r.totalPaise, currency),
    issuedBy: r.issuedBy,
  }
}

export function toPayment(db: MockDb, p: PaymentRow, withDetails = true): Payment {
  const receipt = p.receiptId ? db.parking.receipts.find((r) => r.id === p.receiptId) : undefined
  return {
    id: p.id,
    status: p.status,
    amount: moneyOrZero(p.amountPaise, p.currency),
    method: p.method,
    purpose: p.purpose,
    sessionId: p.sessionId,
    permitId: p.permitId,
    vehicleNumber: p.vehicleNumber,
    description: p.description,
    reference: p.reference,
    createdAt: p.createdAt,
    paidAt: p.paidAt,
    recordedBy: p.recordedBy,
    confirmedBy: p.confirmedBy,
    statusReason: p.statusReason,
    receipt: withDetails && receipt ? toReceipt(db, receipt) : null,
    history: withDetails
      ? p.history.map((e) => ({ type: e.type, status: e.status, amount: money(e.amountPaise, p.currency), method: e.method, reference: e.reference, reason: e.reason, actor: e.actor, at: e.at }))
      : [],
  }
}

/** The rate behind a payment: the session's snapshot, or the rate of the paid-permit request. */
function rateOfPayment(db: MockDb, p: PaymentRow): RateRow | undefined {
  const session = p.sessionId ? db.parking.sessions.find((s) => s.id === p.sessionId) : undefined
  const rateId = session?.rateId ?? db.parking.requests.find((r) => r.permitId && r.permitId === p.permitId)?.rateId
  return rateId ? db.parking.rates.find((r) => r.id === rateId) : undefined
}

/**
 * Issues the receipt of a confirmed payment (ParkingPaymentService.issueReceipt). Call it before the payment is
 * applied to the session. A payment of the whole charge carries the charge lines; any other amount is shown as one
 * line with the rate's tax split out of it.
 */
export function issueReceipt(db: MockDb, p: PaymentRow, issuedBy: string | null, at = new Date().toISOString()) {
  const session = p.sessionId ? db.parking.sessions.find((s) => s.id === p.sessionId) : undefined
  const m = session ? sessionMoney(db, session) : null
  const rate = rateOfPayment(db, p)
  const label = p.description ?? 'Parking charges'
  let lines: ChargeLine[] = [{ label, paise: p.amountPaise }]
  let subtotal = p.amountPaise
  let tax = 0
  let taxLabel: string | null = null
  if (m && m.paid === 0 && m.waived === 0 && p.amountPaise === m.due) {
    lines = m.charge.lines
    subtotal = m.charge.subtotal
    tax = m.charge.tax
    taxLabel = m.charge.taxLabel
  } else if (rate?.taxPercent) {
    tax = Math.round((p.amountPaise * rate.taxPercent) / (100 + rate.taxPercent))
    subtotal = p.amountPaise - tax
    taxLabel = rate.taxLabel ?? `Tax ${rate.taxPercent}%`
    lines = [{ label, paise: subtotal }]
  }
  const receipt: ReceiptRow = {
    id: newId(),
    societyId: p.societyId,
    paymentId: p.id,
    receiptNumber: `${societyCode(db, p.societyId)}-RC-${new Date(at).getFullYear()}-${nextNumber(db, p.societyId, 'receipt')}`,
    issuedAt: at,
    payerName: p.payerName,
    vehicleNumber: p.vehicleNumber,
    lines,
    subtotalPaise: subtotal,
    taxPaise: tax,
    taxLabel,
    totalPaise: p.amountPaise,
    issuedBy,
  }
  db.parking.receipts.push(receipt)
  p.receiptId = receipt.id
  return receipt
}
