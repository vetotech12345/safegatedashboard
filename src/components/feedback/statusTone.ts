import type { BadgeTone } from '@/components/ui/badge'

/** One tone per backend status value, used consistently across modules. */
const TONES: Record<string, BadgeTone> = {
  // generic lifecycle
  ACTIVE: 'success',
  INACTIVE: 'neutral',
  // approvals
  PENDING: 'warning',
  APPROVED: 'success',
  PRE_APPROVED: 'accent',
  REJECTED: 'danger',
  CANCELLED: 'neutral',
  EXPIRED: 'neutral',
  LEFT_AT_GATE: 'accent',
  // movement
  NOT_ENTERED: 'neutral',
  INSIDE: 'primary',
  EXITED: 'neutral',
  CHECKED_IN: 'primary',
  CHECKED_OUT: 'neutral',
  ENTERED: 'primary',
  COMPLETED: 'neutral',
  OUTSIDE: 'neutral',
  // complaints
  OPEN: 'danger',
  IN_PROGRESS: 'warning',
  RESOLVED: 'success',
  CLOSED: 'neutral',
  // residents
  ENDED: 'neutral',
  // notices
  DRAFT: 'neutral',
  PUBLISHED: 'success',
  // subscription
  TRIAL: 'accent',
  BASIC: 'neutral',
  PREMIUM: 'primary',
  // vehicles & parking (V9)
  NOT_SUBMITTED: 'neutral',
  SUSPENDED: 'danger',
  REVOKED: 'neutral',
  PENDING_PAYMENT: 'warning',
  AVAILABLE: 'success',
  OCCUPIED: 'primary',
  RESERVED: 'accent',
  BLOCKED: 'danger',
  OUT_OF_SERVICE: 'danger',
  OVERSTAY: 'danger',
  PAID: 'success',
  FAILED: 'danger',
  REFUNDED: 'neutral',
  WAIVED: 'accent',
  NOT_APPLICABLE: 'neutral',
  // SOS (proposed contract)
  RAISED: 'danger',
  ACKNOWLEDGED: 'warning',
  RESPONDING: 'primary',
  // polls & events (proposed contract)
  UPCOMING: 'primary',
  PAST: 'neutral',
  // gate & kid passes (proposed contract)
  RETURNED: 'success',
  // maintenance bills (proposed contract)
  UNPAID: 'warning',
  PARTIALLY_PAID: 'accent',
}

export function statusTone(status: string | null | undefined): BadgeTone {
  return (status && TONES[status]) || 'neutral'
}
