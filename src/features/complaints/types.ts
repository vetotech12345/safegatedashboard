import type { FlatRef, Instant, TimelineEvent, UserRef, UUID } from '@/types/api'

export type ComplaintStatus = 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED'
export type ComplaintCategory =
  | 'PLUMBING'
  | 'ELECTRICAL'
  | 'LIFT'
  | 'SECURITY'
  | 'HOUSEKEEPING'
  | 'PARKING'
  | 'AMENITIES'
  | 'OTHER'

/** complaints/dto/ComplaintDtos.CommentResponse */
export interface ComplaintComment {
  id: UUID
  authorName: string
  body: string
  internal: boolean
  createdAt: Instant
}

/** complaints/dto/ComplaintDtos.ComplaintResponse */
export interface Complaint {
  id: UUID
  ticketNumber: string
  category: ComplaintCategory
  title: string
  description: string
  /** Signed URLs, valid ~1 hour. */
  attachments: string[]
  createdAt: Instant
  updatedAt: Instant
  status: ComplaintStatus
  adminRemarks: string | null
  flat: FlatRef
  raisedBy: UserRef
  assignedTo: UserRef | null
  resolvedAt: Instant | null
  closedAt: Instant | null
  history: TimelineEvent[]
  comments: ComplaintComment[]
}

/** ComplaintDtos.UpdateComplaintRequest (admin fields) */
export interface UpdateComplaintRequest {
  assignedToUserId?: UUID | null
  adminRemarks?: string | null
}

/** ComplaintDtos.StatusChangeRequest */
export interface ComplaintStatusRequest {
  status: ComplaintStatus
  remarks?: string | null
}

/** ComplaintDtos.CommentRequest */
export interface CommentRequest {
  body: string
  internal?: boolean
}

export interface ComplaintListQuery {
  status?: ComplaintStatus
  category?: ComplaintCategory
  flatId?: string
  q?: string
  page?: number
  size?: number
  sort?: string
}

/** Complaint.TRANSITIONS in the backend. Anything else returns 409 INVALID_STATUS_TRANSITION. */
export const COMPLAINT_TRANSITIONS: Record<ComplaintStatus, ComplaintStatus[]> = {
  OPEN: ['IN_PROGRESS', 'RESOLVED', 'CLOSED'],
  IN_PROGRESS: ['RESOLVED', 'CLOSED'],
  RESOLVED: ['IN_PROGRESS', 'CLOSED'],
  CLOSED: [],
}
