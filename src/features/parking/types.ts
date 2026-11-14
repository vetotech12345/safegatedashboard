/**
 * Vehicle and parking DTOs. Field names match the Java records exactly:
 * vehicle/dto/VehicleDtos, parking/dto/ParkingDtos + ParkingRefs, parkingpayment/dto/PaymentDtos,
 * parkingreport/dto/ParkingReportDtos (backend migration V9).
 */
import type { ActiveStatus, FlatRef, GateRef, Instant, LocalDate, Page, SocietyRef, TimelineEvent, UUID } from '@/types/api'

// ---------------------------------------------------------------- enums

export type VehicleType = 'CAR' | 'BIKE' | 'SCOOTER' | 'OTHER'
export type VehicleCategory = 'RESIDENT' | 'VISITOR' | 'PAID' | 'SOCIETY' | 'STAFF' | 'SERVICE' | 'EMERGENCY'
export type RegistrationStatus = 'NOT_SUBMITTED' | 'PENDING' | 'APPROVED' | 'REJECTED' | 'SUSPENDED'
export type NumberFormat = 'INDIA' | 'GENERIC'
export type ParkingUsage = 'RESIDENT' | 'VISITOR' | 'PAID' | 'SOCIETY' | 'STAFF' | 'SERVICE' | 'EMERGENCY' | 'COMMON' | 'RESERVED'
export type SlotOperationalStatus = 'ACTIVE' | 'OUT_OF_SERVICE'
export type SlotStatus = 'AVAILABLE' | 'OCCUPIED' | 'RESERVED' | 'BLOCKED'
export type AllocationType = 'PERMANENT' | 'TEMPORARY' | 'VISITOR' | 'PAID' | 'SOCIETY'
export type AllocationStatus = 'ACTIVE' | 'PENDING' | 'SUSPENDED' | 'EXPIRED' | 'REVOKED'
export type PermitType = 'RESIDENT' | 'TEMPORARY' | 'VISITOR' | 'PAID_MONTHLY' | 'SOCIETY' | 'STAFF' | 'SERVICE' | 'EMERGENCY'
export type PermitStatus = 'ACTIVE' | 'PENDING_PAYMENT' | 'EXPIRED' | 'REVOKED' | 'SUSPENDED'
export type RequestType = 'ADDITIONAL_SLOT' | 'TEMPORARY_PERMIT' | 'VISITOR_SLOT' | 'PAID_PERMIT'
export type RequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'EXPIRED' | 'CANCELLED'
export type SessionDisplayStatus = 'ACTIVE' | 'OVERSTAY' | 'COMPLETED' | 'CANCELLED'
/** Stored session status (report filter). */
export type SessionStatus = 'ACTIVE' | 'COMPLETED' | 'CANCELLED'
export type SessionScope = 'MINE' | 'ACTIVE' | 'OVERSTAY' | 'HISTORY'
export type ChargeStatus = 'NOT_APPLICABLE' | 'PENDING' | 'PAID' | 'WAIVED' | 'FAILED'
export type SearchField = 'VEHICLE' | 'FLAT' | 'SLOT' | 'PERMIT'
export type BillingUnit = 'HOURLY' | 'DAILY' | 'MONTHLY'
export type RateAppliesTo = 'VISITOR' | 'RESIDENT' | 'PUBLIC' | 'ALL'
/** `PAID` is the brief's "CONFIRMED". */
export type PaymentStatus = 'PENDING' | 'PAID' | 'FAILED' | 'REFUNDED' | 'WAIVED'
export type PaymentMethod = 'CASH' | 'UPI_AT_GATE' | 'CARD_AT_GATE' | 'UPI' | 'BANK_TRANSFER' | 'ONLINE' | 'WAIVER'
export type PaymentPurpose = 'SESSION' | 'PERMIT'
export type PaymentEventType = 'CREATED' | 'CONFIRMED' | 'FAILED' | 'REFUNDED' | 'WAIVED'

/** PaymentMethod.MANUAL: what the office may record. ONLINE needs a provider; WAIVER is an adjustment. */
export const MANUAL_PAYMENT_METHODS: PaymentMethod[] = ['CASH', 'UPI_AT_GATE', 'CARD_AT_GATE', 'UPI', 'BANK_TRANSFER']
export const VEHICLE_TYPES: VehicleType[] = ['CAR', 'BIKE', 'SCOOTER', 'OTHER']

// ---------------------------------------------------------------- refs

/** Decimal string with two places + ISO 4217 code. Never parsed for arithmetic in the UI. */
export interface Money {
  amount: string
  currency: string
}
export interface AreaRef {
  id: UUID
  name: string
  level: string | null
}
/** `vehicleTypes` = the vehicle types the slot accepts (two-wheelers share). */
export interface SlotRef {
  id: UUID
  number: string
  area: AreaRef
  vehicleTypes: VehicleType[]
}
export interface VehicleRef {
  id: UUID
  registrationNumber: string
  vehicleType: VehicleType
  make: string | null
  model: string | null
  color: string | null
}
export interface PermitRef {
  id: UUID
  permitNumber: string
  type: PermitType
  status: PermitStatus
  validUntil: Instant | null
}

// ---------------------------------------------------------------- settings

export interface Capacity {
  totalSlots: number
  residentSlots: number
  visitorSlots: number
  paidSlots: number
  reservedSlots: number
  outOfServiceSlots: number
}

/** ParkingDtos.ParkingSettingsResponse */
export interface ParkingSettings {
  societyId: UUID
  visitorParkingEnabled: boolean
  visitorParkingAutoApprove: boolean
  maxVisitorParkingHours: number
  paidParkingEnabled: boolean
  externalPaidParkingAllowed: boolean
  freeGraceMinutes: number
  maxVehiclesPerFlat: number
  maxTemporaryPermitDays: number
  residentEntryRequiresPermit: boolean
  paymentRequiredBeforeExit: boolean
  emergencyOverrideAllowed: boolean
  vehicleNumberFormat: NumberFormat
  allowedVehicleTypes: VehicleType[]
  acceptedPaymentMethods: PaymentMethod[]
  currency: string
  rules: string[]
  onlinePaymentEnabled: boolean
  capacity: Capacity
  updatedAt: Instant | null
}

/** ParkingDtos.ParkingSettingsRequest — full replacement, every field required. */
export type ParkingSettingsRequest = Omit<ParkingSettings, 'societyId' | 'onlinePaymentEnabled' | 'capacity' | 'updatedAt'>

// ---------------------------------------------------------------- vehicles

export interface RegistrationView {
  status: RegistrationStatus
  submittedAt: Instant | null
  reviewedAt: Instant | null
  reviewedBy: string | null
  remarks: string | null
}

/** VehicleDtos.VehicleResponse */
export interface Vehicle {
  id: UUID
  registrationNumber: string
  vehicleType: VehicleType
  make: string | null
  model: string | null
  color: string | null
  category: VehicleCategory
  society: SocietyRef
  flat: FlatRef | null
  ownerName: string | null
  active: boolean
  registration: RegistrationView
  assignedSlot: SlotRef | null
  activePermit: PermitRef | null
  createdAt: Instant
  updatedAt: Instant
}

export interface CreateVehicleRequest {
  registrationNumber: string
  vehicleType: VehicleType
  make?: string | null
  model?: string | null
  color?: string | null
  flatId?: UUID | null
  category?: VehicleCategory
  ownerName?: string | null
  numberFormat?: NumberFormat | null
}

export interface UpdateVehicleRequest {
  registrationNumber?: string
  vehicleType?: VehicleType
  make?: string | null
  model?: string | null
  color?: string | null
  active?: boolean
  numberFormat?: NumberFormat | null
  ownerName?: string | null
}

export interface VehicleListQuery {
  q?: string
  category?: VehicleCategory
  status?: RegistrationStatus
  flatId?: string
  active?: boolean
  page?: number
  size?: number
  sort?: string
}

/** ParkingDtos.VehicleSearchResult — owners are role labels, never contact data. */
export interface VehicleSearchResult {
  vehicleNumber: string
  vehicleType: VehicleType
  category: VehicleCategory
  make: string | null
  model: string | null
  color: string | null
  ownerLabel: string | null
  flat: FlatRef | null
  slot: SlotRef | null
  permit: PermitRef | null
  registrationStatus: RegistrationStatus | null
  insideNow: boolean
  activeSessionId: UUID | null
  vehicleId: UUID | null
}

// ---------------------------------------------------------------- areas & slots

/** ParkingDtos.AreaResponse — `notes` is the description. Counts are live. */
export interface ParkingArea {
  id: UUID
  code: string
  name: string
  level: string | null
  usage: ParkingUsage
  vehicleTypes: VehicleType[]
  totalSlots: number
  availableSlots: number
  occupiedSlots: number
  outOfServiceSlots: number
  reserved: boolean
  notes: string | null
  status: ActiveStatus
  createdAt: Instant
  updatedAt: Instant
}

export interface CreateAreaRequest {
  code: string
  name: string
  level?: string | null
  description?: string | null
  usage: ParkingUsage
  vehicleTypes: VehicleType[]
}

export interface UpdateAreaRequest {
  name?: string
  level?: string | null
  description?: string | null
  usage?: ParkingUsage
  vehicleTypes?: VehicleType[]
  status?: ActiveStatus
}

export interface AllocationSummary {
  id: UUID
  allocationType: AllocationType
  status: AllocationStatus
  flat: FlatRef | null
  vehicleNumber: string | null
  validFrom: Instant
  validUntil: Instant | null
}

/**
 * ParkingDtos.SlotResponse. `status` is the combined display state; `allocated`, `occupied`, `reserved` and
 * `operationalStatus` are independent facts (an allocated slot is not assumed to be occupied).
 */
export interface ParkingSlot {
  id: UUID
  number: string
  area: AreaRef
  vehicleTypes: VehicleType[]
  vehicleType: VehicleType
  usage: ParkingUsage
  status: SlotStatus
  operationalStatus: SlotOperationalStatus
  allocated: boolean
  occupied: boolean
  reserved: boolean
  occupiedBy: string | null
  currentAllocation: AllocationSummary | null
  outOfServiceReason: string | null
  notes: string | null
  createdAt: Instant
  updatedAt: Instant
}

export interface SlotListQuery {
  areaId?: string
  usage?: ParkingUsage
  operationalStatus?: SlotOperationalStatus
  vehicleType?: VehicleType
  q?: string
  page?: number
  size?: number
}

export interface CreateSlotRequest {
  areaId: UUID
  number: string
  vehicleType: VehicleType
  usage?: ParkingUsage | null
  notes?: string | null
}

export interface BulkCreateSlotsRequest {
  areaId: UUID
  prefix: string
  from: number
  to: number
  padding?: number | null
  vehicleType: VehicleType
  usage?: ParkingUsage | null
}

export interface UpdateSlotRequest {
  number?: string
  vehicleType?: VehicleType
  usage?: ParkingUsage
  operationalStatus?: SlotOperationalStatus
  outOfServiceReason?: string | null
  notes?: string | null
}

export interface AreaAvailability {
  area: AreaRef
  available: number
  total: number
}

export interface Availability {
  usage: ParkingUsage
  vehicleType: VehicleType
  from: Instant
  until: Instant
  availableSlots: number
  totalSlots: number
  areas: AreaAvailability[]
  nextAvailableAt: Instant | null
  paidAlternativeAvailable: boolean
}

// ---------------------------------------------------------------- allocations & permits

/** ParkingDtos.AllocationResponse */
export interface Allocation {
  id: UUID
  slot: SlotRef
  allocationType: AllocationType
  status: AllocationStatus
  flat: FlatRef | null
  vehicle: VehicleRef | null
  validFrom: Instant
  validUntil: Instant | null
  permit: PermitRef | null
  requestId: UUID | null
  notes: string | null
  endReason: string | null
  createdAt: Instant
}

export interface AllocationListQuery {
  status?: AllocationStatus
  type?: AllocationType
  flatId?: string
  slotId?: string
  vehicleId?: string
  page?: number
  size?: number
}

export interface CreateAllocationRequest {
  slotId: UUID
  allocationType: AllocationType
  flatId?: UUID | null
  vehicleId?: UUID | null
  validFrom?: Instant | null
  validUntil?: Instant | null
  notes?: string | null
  issuePermit?: boolean
}

export interface UpdateAllocationRequest {
  validUntil?: Instant | null
  vehicleId?: UUID | null
  status?: 'REVOKED' | 'SUSPENDED' | 'ACTIVE'
  reason?: string | null
  notes?: string | null
}

export interface TransferAllocationRequest {
  slotId: UUID
  flatId?: UUID | null
  vehicleId?: UUID | null
  reason?: string | null
}

/** ParkingDtos.PermitResponse */
export interface Permit {
  id: UUID
  permitNumber: string
  type: PermitType
  status: PermitStatus
  holderName: string | null
  vehicleNumber: string
  vehicleType: VehicleType | null
  vehicleId: UUID | null
  flat: FlatRef | null
  slot: SlotRef | null
  area: AreaRef | null
  validFrom: Instant
  validUntil: Instant | null
  issuedBy: string | null
  conditions: string[]
  revokedAt: Instant | null
  revokeReason: string | null
}

export interface PermitListQuery {
  status?: PermitStatus
  type?: PermitType
  q?: string
  page?: number
  size?: number
}

export interface IssuePermitRequest {
  type: PermitType
  vehicleId?: UUID | null
  vehicleNumber?: string | null
  vehicleType?: VehicleType | null
  flatId?: UUID | null
  slotId?: UUID | null
  areaId?: UUID | null
  holderName?: string | null
  validFrom?: Instant | null
  validUntil?: Instant | null
  conditions?: string[]
}

// ---------------------------------------------------------------- requests

export interface VisitorBlock {
  visitorId: UUID | null
  name: string | null
  mobile: string | null
  purpose: string | null
  expectedArrival: Instant | null
  expectedDeparture: Instant | null
}

/** ParkingDtos.RequestResponse (resident requests and visitor parking). */
export interface ParkingRequest {
  id: UUID
  referenceNumber: string
  type: RequestType
  status: RequestStatus
  flat: FlatRef | null
  vehicle: VehicleRef | null
  vehicleNumber: string | null
  vehicleType: VehicleType | null
  preferredArea: AreaRef | null
  rate: Rate | null
  validFrom: Instant | null
  validUntil: Instant | null
  reason: string | null
  createdAt: Instant
  decidedAt: Instant | null
  decidedBy: string | null
  decisionRemarks: string | null
  assignedSlot: SlotRef | null
  permit: PermitRef | null
  visitor: VisitorBlock | null
  quote: Quote | null
  requestedBy: string | null
  autoApproved: boolean
}

export interface RequestListQuery {
  status?: RequestStatus
  type?: RequestType
  page?: number
  size?: number
}

export interface DecideRequest {
  slotId?: UUID | null
  remarks?: string | null
}

// ---------------------------------------------------------------- sessions

export interface Charges {
  rate: Rate | null
  estimated: Money | null
  final: Money | null
  paymentStatus: ChargeStatus
  paymentId: UUID | null
  paidUntil: Instant | null
  paid: Money | null
  outstanding: Money | null
}

/** ParkingDtos.SessionResponse. `history` is filled on the detail endpoint only. */
export interface ParkingSession {
  id: UUID
  vehicleNumber: string
  vehicleType: VehicleType
  category: VehicleCategory
  vehicle: VehicleRef | null
  visitorId: UUID | null
  visitorName: string | null
  flat: FlatRef | null
  slot: SlotRef | null
  permit: PermitRef | null
  entryGate: GateRef | null
  entryAt: Instant
  exitGate: GateRef | null
  exitAt: Instant | null
  validUntil: Instant | null
  status: SessionDisplayStatus
  charges: Charges | null
  exitAllowed: boolean
  exitBlockedReason: string | null
  recordedBy: string | null
  emergencyOverride: boolean
  overrideReason: string | null
  parkingRequestId: UUID | null
  history: TimelineEvent[]
}

export interface SessionListQuery {
  scope?: SessionScope
  vehicleId?: string
  category?: VehicleCategory
  q?: string
  paid?: boolean
  from?: Instant
  to?: Instant
  page?: number
  size?: number
}

/** ParkingDtos.GuardParkingDashboard (admins may read it too). */
export interface GateParkingDashboard {
  vehiclesInside: number
  todayEntries: number
  todayExits: number
  visitorVehiclesWaiting: number
  pendingRequests: number
  activePaidSessions: number
  overstayCount: number
  areas: ParkingArea[]
  recentSessions: ParkingSession[]
}

// ---------------------------------------------------------------- rates & quotes

/** PaymentDtos.RateResponse */
export interface Rate {
  id: UUID
  code: string
  name: string
  description: string | null
  billingUnit: BillingUnit
  vehicleType: VehicleType | null
  appliesTo: RateAppliesTo
  amount: Money
  freeMinutes: number
  gracePeriodMinutes: number
  maxPerDay: Money | null
  overstayHourlyRate: Money | null
  taxPercent: string | null
  taxLabel: string | null
  area: AreaRef | null
  effectiveFrom: Instant | null
  effectiveUntil: Instant | null
  active: boolean
}

export interface RateListQuery {
  vehicleType?: VehicleType
  billingUnit?: BillingUnit
  appliesTo?: RateAppliesTo
  includeInactive?: boolean
}

/** Amounts are decimal strings ("30.00") as the backend's BigDecimal fields accept them. */
export interface CreateRateRequest {
  code: string
  name: string
  description?: string | null
  areaId?: UUID | null
  vehicleType?: VehicleType | null
  appliesTo: RateAppliesTo
  billingUnit: BillingUnit
  amount: string
  freeMinutes?: number | null
  gracePeriodMinutes?: number | null
  maxPerDay?: string | null
  overstayHourlyRate?: string | null
  taxPercent?: string | null
  taxLabel?: string | null
  effectiveFrom?: Instant | null
  effectiveUntil?: Instant | null
}

export interface UpdateRateRequest {
  name?: string
  description?: string | null
  amount?: string
  freeMinutes?: number | null
  gracePeriodMinutes?: number | null
  maxPerDay?: string | null
  clearMaxPerDay?: boolean
  overstayHourlyRate?: string | null
  taxPercent?: string | null
  taxLabel?: string | null
  effectiveUntil?: Instant | null
  active?: boolean
}

export interface QuoteRequest {
  rateId?: UUID
  vehicleType?: VehicleType | null
  from?: Instant
  until?: Instant
  sessionId?: UUID
}

export interface QuoteLine {
  label: string
  amount: Money
}

/** PaymentDtos.QuoteResponse — `total` is the amount due now (subtotal + tax − alreadyPaid). */
export interface Quote {
  id: UUID
  rate: Rate | null
  sessionId: UUID | null
  permitId: UUID | null
  from: Instant
  until: Instant
  billableMinutes: number
  lines: QuoteLine[]
  subtotal: Money
  tax: Money
  taxLabel: string | null
  alreadyPaid: Money
  total: Money
  calculatedAt: Instant
  expiresAt: Instant
}

// ---------------------------------------------------------------- payments & receipts

export interface PaymentEvent {
  type: PaymentEventType
  status: PaymentStatus
  amount: Money | null
  method: PaymentMethod | null
  reference: string | null
  reason: string | null
  actor: string | null
  at: Instant
}

/** PaymentDtos.ReceiptResponse */
export interface Receipt {
  id: UUID
  paymentId: UUID
  receiptNumber: string
  issuedAt: Instant
  payerName: string | null
  societyName: string
  vehicleNumber: string | null
  lines: QuoteLine[]
  subtotal: Money
  tax: Money
  taxLabel: string | null
  total: Money
  issuedBy: string | null
}

/** PaymentDtos.PaymentResponse */
export interface Payment {
  id: UUID
  status: PaymentStatus
  amount: Money
  method: PaymentMethod | null
  purpose: PaymentPurpose
  sessionId: UUID | null
  permitId: UUID | null
  vehicleNumber: string | null
  description: string | null
  reference: string | null
  createdAt: Instant
  paidAt: Instant | null
  recordedBy: string | null
  confirmedBy: string | null
  statusReason: string | null
  receipt: Receipt | null
  history: PaymentEvent[]
}

export interface PaymentListQuery {
  status?: PaymentStatus
  purpose?: PaymentPurpose
  sessionId?: string
  permitId?: string
  from?: Instant
  to?: Instant
  page?: number
  size?: number
}

/** No amount: the server records its own outstanding amount. */
export interface ManualPaymentRequest {
  sessionId?: UUID | null
  permitId?: UUID | null
  method: PaymentMethod
  reference?: string | null
  payerName?: string | null
  notes?: string | null
  confirm?: boolean
}

export interface ConfirmPaymentRequest {
  method?: PaymentMethod | null
  reference?: string | null
}

export interface WaiverRequest {
  sessionId?: UUID | null
  permitId?: UUID | null
  reason: string
}

// ---------------------------------------------------------------- reports

export interface SlotCounts {
  total: number
  inService: number
  outOfService: number
  allocated: number
  unallocated: number
  occupied: number
  vacant: number
  reserved: number
  available: number
}

export interface ParkingOverview {
  generatedAt: Instant
  slots: SlotCounts
  registeredVehicles: number
  pendingVehicles: number
  vehiclesInside: number
  activeAllocations: number
  activePermits: number
  expiredPermits: number
  pendingRequests: number
  overstays: number
  todayEntries: number
  todayExits: number
  pendingPayments: number
  pendingAmount: Money
  revenueToday: Money
  revenueThisMonth: Money
}

export interface AreaOccupancy {
  area: AreaRef
  code: string
  usage: ParkingUsage
  active: boolean
  slots: SlotCounts
  occupancyPercent: number
}

export interface UsageOccupancy {
  usage: ParkingUsage
  slots: SlotCounts
}

export interface OccupancyReport {
  generatedAt: Instant
  total: SlotCounts
  areas: AreaOccupancy[]
  usages: UsageOccupancy[]
}

export interface SessionsReport {
  from: LocalDate
  to: LocalDate
  totalSessions: number
  byCategory: Record<string, number>
  paidSessions: number
  overrideEntries: number
  overstays: number
  averageDurationMinutes: number
  sessions: Page<ParkingSession>
}

export interface AmountCount {
  key: string
  amount: Money
  count: number
}

export interface RevenueReport {
  from: LocalDate
  to: LocalDate
  currency: string
  collected: Money
  collectedCount: number
  refunded: Money
  waived: Money
  net: Money
  pendingAmount: Money
  pendingCount: number
  byMethod: AmountCount[]
  byPurpose: AmountCount[]
  daily: AmountCount[]
  monthly: AmountCount[]
}

export interface ReportRangeQuery {
  from?: LocalDate
  to?: LocalDate
}

export interface SessionsReportQuery extends ReportRangeQuery {
  category?: VehicleCategory
  status?: SessionStatus
  page?: number
  size?: number
}
