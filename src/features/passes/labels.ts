export const GATE_PASS_PURPOSE_LABELS: Record<string, string> = {
  SHIFTING: 'Shifting',
  REPAIR: 'Repair',
  SALE: 'Sale',
  DONATION: 'Donation',
  OTHER: 'Other',
}

export const GATE_PASS_STATUS_LABELS: Record<string, string> = {
  ACTIVE: 'Active',
  EXITED: 'Exited',
  REJECTED: 'Rejected',
  CANCELLED: 'Cancelled',
  EXPIRED: 'Expired',
}

export const KID_PASS_STATUS_LABELS: Record<string, string> = {
  ACTIVE: 'Active',
  EXITED: 'Out',
  RETURNED: 'Returned',
  CANCELLED: 'Cancelled',
  EXPIRED: 'Expired',
}

/** Kid pass "type" filter: whether the child leaves alone (`companion: null`) or with someone. */
export const KID_PASS_TYPE_LABELS: Record<string, string> = {
  ALONE: 'Alone',
  ACCOMPANIED: 'With a companion',
}
