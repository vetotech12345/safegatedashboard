import type { FlatRef, Instant, LocalDate, Money, PageQuery, UUID } from '@/types/api'

/**
 * Maintenance billing. PROPOSED contract written by the dashboard team: docs/contracts/billing.md.
 * Neither the backend nor the Flutter app has it yet; the dashboard runs on the mock only.
 * Amounts are `Money` decimal strings on the wire; any arithmetic in the dashboard is done in integer paise
 * (utils/money.ts).
 */

/** "2026-11" */
export type Period = string

export type ChargeBasis = 'PER_FLAT' | 'PER_SQFT'

export interface RateComponent {
  code: string
  name: string
  basis: ChargeBasis
  rate: Money
}

export interface RateConfig {
  components: RateComponent[]
  dueDay: number
  updatedAt: Instant
  updatedBy: string | null
}

export interface RateConfigRequest {
  components: { code: string; name: string; basis: ChargeBasis; rate: string }[]
  dueDay: number
}

export interface BillLine {
  code: string
  name: string
  description: string
  amount: Money
}

export type BillStatus = 'UNPAID' | 'PARTIALLY_PAID' | 'PAID'
export type PaymentMode = 'CASH' | 'UPI' | 'BANK_TRANSFER' | 'CHEQUE' | 'CARD'

export interface BillPayment {
  id: UUID
  amount: Money
  mode: PaymentMode
  reference: string | null
  paidOn: LocalDate
  recordedBy: string
  recordedAt: Instant
}

export interface Bill {
  id: UUID
  number: string
  flat: FlatRef
  period: Period
  issuedAt: Instant
  dueDate: LocalDate
  lines: BillLine[]
  total: Money
  paid: Money
  balance: Money
  status: BillStatus
  overdue: boolean
  payments: BillPayment[]
}

export interface BillListQuery extends PageQuery {
  period?: Period
  status?: BillStatus
  overdue?: boolean
  flatId?: string
}

export interface BillRunPreview {
  period: Period
  dueDate: LocalDate
  bills: { flat: FlatRef; lines: BillLine[]; total: Money }[]
  newBills: number
  alreadyBilled: number
  total: Money
  warnings: string[]
}

export interface BillRunResult {
  period: Period
  created: number
  skipped: number
  total: Money
}

export interface PaymentRequest {
  /** Decimal string, e.g. "2000" or "2000.50". */
  amount: string
  mode: PaymentMode
  reference: string | null
  paidOn: LocalDate
}

export interface Defaulter {
  flat: FlatRef
  overdueBills: number
  oldestDueDate: LocalDate
  buckets: { days0to30: Money; days31to60: Money; days61to90: Money; days90plus: Money }
  totalOverdue: Money
}
