// DEVELOPMENT ONLY. Mock state for gate passes and kid exit passes (proposed contract, no backend yet).

import type { GatePassPurpose, GatePassStatus, KidPassStatus } from '@/features/passes/types'
import type { TimelineEvent } from '@/types/api'

export interface GatePassRow {
  id: string
  societyId: string
  flatId: string
  code: string
  purpose: GatePassPurpose
  items: { name: string; quantity: number }[]
  carrierName: string
  carrierMobile: string | null
  vehicleNumber: string | null
  validFrom: string
  validUntil: string
  status: GatePassStatus
  createdByName: string
  createdByMobile: string | null
  createdAt: string
  checkedAt: string | null
  checkedBy: string | null
  gateId: string | null
  rejectionReason: string | null
  history: TimelineEvent[]
}

export interface KidPassRow {
  id: string
  societyId: string
  flatId: string
  childMemberId: string
  childName: string
  validFrom: string
  validUntil: string
  status: KidPassStatus
  createdByName: string
  createdByMobile: string | null
  createdAt: string
  companion: string | null
  note: string | null
  exitAt: string | null
  exitGateId: string | null
  exitRecordedBy: string | null
  returnAt: string | null
  returnRecordedBy: string | null
  history: TimelineEvent[]
}

export interface PassesState {
  gatePasses: GatePassRow[]
  kidPasses: KidPassRow[]
}

export function emptyPassesState(): PassesState {
  return { gatePasses: [], kidPasses: [] }
}
