import type { FlatRef, GateRef, Instant, TimelineEvent, UUID } from '@/types/api'
import type { MovementStatus } from '@/features/visitors/types'

export type DeliveryCategory = 'FOOD' | 'GROCERY' | 'COURIER' | 'ECOMMERCE' | 'OTHER'
export type DeliveryApprovalStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'LEFT_AT_GATE' | 'CANCELLED'
export type DeliveryDisplayStatus =
  | 'PENDING'
  | 'APPROVED'
  | 'REJECTED'
  | 'LEFT_AT_GATE'
  | 'ENTERED'
  | 'COMPLETED'
  | 'CANCELLED'
export type DeliveryScope = 'PENDING' | 'ACTIVE' | 'HISTORY'

/** deliveries/dto/DeliveryDtos.DeliveryResponse */
export interface Delivery {
  id: UUID
  category: DeliveryCategory
  company: string
  agentName: string | null
  agentMobile: string | null
  flat: FlatRef
  gate: GateRef | null
  status: DeliveryDisplayStatus
  approvalStatus: DeliveryApprovalStatus
  movementStatus: MovementStatus
  requestedAt: Instant
  requiresApproval: boolean
  decidedAt: Instant | null
  decidedBy: string | null
  entryAt: Instant | null
  exitAt: Instant | null
  packageCount: number
  notes: string | null
  history: TimelineEvent[]
}

export interface DeliveryListQuery {
  scope?: DeliveryScope
  q?: string
  from?: string
  flatId?: string
  page?: number
  size?: number
}
