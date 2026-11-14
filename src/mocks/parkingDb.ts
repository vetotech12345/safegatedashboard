// DEVELOPMENT ONLY. Mock rows for vehicles and parking (backend V9). Never bundled in production builds.
// Money is stored in paise (integers) so the mock "server" can price exactly like PricingCalculator.java.

import type {
  AllocationStatus,
  AllocationType,
  BillingUnit,
  NumberFormat,
  ParkingUsage,
  PaymentEventType,
  PaymentMethod,
  PaymentPurpose,
  PaymentStatus,
  PermitStatus,
  PermitType,
  RateAppliesTo,
  RegistrationStatus,
  RequestStatus,
  RequestType,
  SessionStatus,
  SlotOperationalStatus,
  VehicleCategory,
  VehicleType,
  VisitorBlock,
} from '@/features/parking/types'
import type { ActiveStatus } from '@/types/api'

export interface ParkingSettingsRow {
  societyId: string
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
  updatedAt: string | null
}

export interface VehicleRow {
  id: string
  societyId: string
  registrationNumber: string
  vehicleType: VehicleType
  make: string | null
  model: string | null
  color: string | null
  category: VehicleCategory
  flatId: string | null
  ownerName: string | null
  active: boolean
  numberFormat: NumberFormat | null
  registrationStatus: RegistrationStatus
  submittedAt: string | null
  reviewedAt: string | null
  reviewedBy: string | null
  remarks: string | null
  createdAt: string
  updatedAt: string
}

export interface AreaRow {
  id: string
  societyId: string
  code: string
  name: string
  level: string | null
  description: string | null
  usage: ParkingUsage
  vehicleTypes: VehicleType[]
  status: ActiveStatus
  createdAt: string
  updatedAt: string
}

export interface SlotRow {
  id: string
  societyId: string
  areaId: string
  number: string
  vehicleType: VehicleType
  usage: ParkingUsage
  operationalStatus: SlotOperationalStatus
  outOfServiceReason: string | null
  notes: string | null
  createdAt: string
  updatedAt: string
}

export interface AllocationRow {
  id: string
  societyId: string
  slotId: string
  allocationType: AllocationType
  status: AllocationStatus
  flatId: string | null
  vehicleId: string | null
  validFrom: string
  validUntil: string | null
  requestId: string | null
  notes: string | null
  endReason: string | null
  createdAt: string
}

export interface PermitRow {
  id: string
  societyId: string
  permitNumber: string
  type: PermitType
  status: PermitStatus
  holderName: string | null
  vehicleNumber: string
  vehicleType: VehicleType | null
  vehicleId: string | null
  flatId: string | null
  slotId: string | null
  areaId: string | null
  allocationId: string | null
  validFrom: string
  validUntil: string | null
  issuedBy: string | null
  conditions: string[]
  revokedAt: string | null
  revokeReason: string | null
}

export interface RequestRow {
  id: string
  societyId: string
  referenceNumber: string
  type: RequestType
  status: RequestStatus
  flatId: string
  vehicleId: string | null
  vehicleNumber: string | null
  vehicleType: VehicleType | null
  preferredAreaId: string | null
  rateId: string | null
  /** Visitor parking: VISITOR (default) or PAID. */
  parkingType: 'VISITOR' | 'PAID' | null
  validFrom: string | null
  validUntil: string | null
  reason: string | null
  createdAt: string
  decidedAt: string | null
  decidedBy: string | null
  decisionRemarks: string | null
  slotId: string | null
  permitId: string | null
  allocationId: string | null
  visitor: VisitorBlock | null
  requestedBy: string | null
  autoApproved: boolean
}

export interface SessionRow {
  id: string
  societyId: string
  vehicleNumber: string
  vehicleType: VehicleType
  category: VehicleCategory
  vehicleId: string | null
  visitorId: string | null
  visitorName: string | null
  flatId: string | null
  slotId: string | null
  permitId: string | null
  entryGateId: string | null
  entryAt: string
  exitGateId: string | null
  exitAt: string | null
  cancelledAt: string | null
  cancelReason: string | null
  validUntil: string | null
  status: SessionStatus
  /** Rate snapshot at entry (paid sessions only). */
  rateId: string | null
  /** Final charge in paise, set at exit. */
  finalPaise: number | null
  paidPaise: number
  recordedBy: string | null
  exitRecordedBy: string | null
  emergencyOverride: boolean
  overrideReason: string | null
  parkingRequestId: string | null
}

export interface RateRow {
  id: string
  societyId: string
  code: string
  name: string
  description: string | null
  areaId: string | null
  vehicleType: VehicleType | null
  appliesTo: RateAppliesTo
  billingUnit: BillingUnit
  amountPaise: number
  freeMinutes: number
  gracePeriodMinutes: number
  maxPerDayPaise: number | null
  overstayHourlyPaise: number | null
  taxPercent: number | null
  taxLabel: string | null
  effectiveFrom: string | null
  effectiveUntil: string | null
  active: boolean
  createdAt: string
}

export interface PaymentEventRow {
  type: PaymentEventType
  status: PaymentStatus
  amountPaise: number | null
  method: PaymentMethod | null
  reference: string | null
  reason: string | null
  actor: string | null
  at: string
}

export interface PaymentRow {
  id: string
  societyId: string
  status: PaymentStatus
  amountPaise: number
  currency: string
  method: PaymentMethod | null
  purpose: PaymentPurpose
  sessionId: string | null
  permitId: string | null
  flatId: string | null
  vehicleNumber: string | null
  description: string | null
  reference: string | null
  payerName: string | null
  createdAt: string
  paidAt: string | null
  refundedAt: string | null
  recordedBy: string | null
  confirmedBy: string | null
  statusReason: string | null
  receiptId: string | null
  history: PaymentEventRow[]
}

export interface ReceiptRow {
  id: string
  societyId: string
  paymentId: string
  receiptNumber: string
  issuedAt: string
  payerName: string | null
  vehicleNumber: string | null
  lines: { label: string; paise: number }[]
  subtotalPaise: number
  taxPaise: number
  taxLabel: string | null
  totalPaise: number
  issuedBy: string | null
}

export interface ParkingState {
  settings: ParkingSettingsRow[]
  vehicles: VehicleRow[]
  areas: AreaRow[]
  slots: SlotRow[]
  allocations: AllocationRow[]
  permits: PermitRow[]
  requests: RequestRow[]
  sessions: SessionRow[]
  rates: RateRow[]
  payments: PaymentRow[]
  receipts: ReceiptRow[]
  /** Sequence numbers per society + kind (permit, request, receipt). */
  counters: Record<string, number>
  /** Next time (epoch ms) the gate simulator records a vehicle movement. */
  nextSimulationAt: number
}
