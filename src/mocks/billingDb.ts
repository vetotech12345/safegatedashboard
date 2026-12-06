// DEVELOPMENT ONLY. Mock state for maintenance billing (contract proposed in docs/contracts/billing.md).
// Every amount is an integer number of paise, so the mock never does floating-point money arithmetic.

import type { ChargeBasis, PaymentMode } from '@/features/billing/types'

export interface RateConfigRow {
  societyId: string
  components: { code: string; name: string; basis: ChargeBasis; ratePaise: number }[]
  dueDay: number
  updatedAt: string
  updatedByName: string | null
}

export interface BillPaymentRow {
  id: string
  amountPaise: number
  mode: PaymentMode
  reference: string | null
  paidOn: string
  recordedByName: string
  recordedAt: string
}

export interface BillRow {
  id: string
  societyId: string
  flatId: string
  number: string
  period: string
  issuedAt: string
  dueDate: string
  lines: { code: string; name: string; description: string; amountPaise: number }[]
  totalPaise: number
  payments: BillPaymentRow[]
}

export interface BillingState {
  configs: RateConfigRow[]
  bills: BillRow[]
  /** Next bill sequence per society and period. */
  counters: Record<string, number>
}

export function emptyBillingState(): BillingState {
  return { configs: [], bills: [], counters: {} }
}
