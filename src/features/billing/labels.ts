export const BILL_STATUS_LABELS: Record<string, string> = {
  UNPAID: 'Unpaid',
  PARTIALLY_PAID: 'Partly paid',
  PAID: 'Paid',
}

/** Bill list filter: the three statuses plus "overdue" (a flag on the bill, any unpaid status). */
export const BILL_FILTER_LABELS: Record<string, string> = {
  ...BILL_STATUS_LABELS,
  OVERDUE: 'Overdue',
}

export const PAYMENT_MODE_LABELS: Record<string, string> = {
  CASH: 'Cash',
  UPI: 'UPI',
  BANK_TRANSFER: 'Bank transfer',
  CHEQUE: 'Cheque',
  CARD: 'Card',
}

export const CHARGE_BASIS_LABELS: Record<string, string> = {
  PER_FLAT: 'Per flat',
  PER_SQFT: 'Per sq ft',
}

export const AGEING_BUCKETS = [
  { key: 'days0to30', label: '0–30 days' },
  { key: 'days31to60', label: '31–60 days' },
  { key: 'days61to90', label: '61–90 days' },
  { key: 'days90plus', label: 'Over 90 days' },
] as const
