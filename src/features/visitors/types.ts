import type { FlatRef, GateRef, Instant, TimelineEvent, UUID } from '@/types/api'

export type VisitorType = 'GUEST' | 'FAMILY' | 'SERVICE' | 'DELIVERY' | 'CAB' | 'OTHER'
export type VisitorSource = 'WALK_IN' | 'INVITATION'
export type VisitorApprovalStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED' | 'EXPIRED'
export type MovementStatus = 'NOT_ENTERED' | 'INSIDE' | 'EXITED'
/** Single status derived by the backend for the Flutter app. */
export type VisitorDisplayStatus =
  | 'PENDING'
  | 'APPROVED'
  | 'REJECTED'
  | 'PRE_APPROVED'
  | 'CHECKED_IN'
  | 'CHECKED_OUT'
  | 'CANCELLED'
  | 'EXPIRED'
export type VisitorScope = 'PENDING' | 'EXPECTED' | 'INSIDE' | 'HISTORY'

/** visitors/dto/VisitorDtos.VisitorResponse. Approval and movement are separate fields. */
export interface Visitor {
  id: UUID
  name: string
  mobile: string
  type: VisitorType
  photoUrl: string | null
  flat: FlatRef
  gate: GateRef | null
  purpose: string | null
  status: VisitorDisplayStatus
  approvalStatus: VisitorApprovalStatus
  movementStatus: MovementStatus
  source: VisitorSource
  requestedAt: Instant
  decidedAt: Instant | null
  decidedBy: string | null
  rejectionReason: string | null
  entryAt: Instant | null
  exitAt: Instant | null
  vehicleNumber: string | null
  createdBy: string | null
  passCode: string | null
  validFrom: Instant | null
  validUntil: Instant | null
  guestCount: number
  notes: string | null
  history: TimelineEvent[]
}

/** Query params accepted by GET /visitors. */
export interface VisitorListQuery {
  scope?: VisitorScope
  status?: VisitorDisplayStatus
  q?: string
  /** ISO instant */
  from?: string
  flatId?: string
  page?: number
  size?: number
}
