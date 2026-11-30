// DEVELOPMENT ONLY. Mock state for SOS / emergency alerts (proposed contract, no backend yet).

import type { EmergencyAlertStatus, EmergencyCategory } from '@/features/sos/types'
import type { TimelineEvent } from '@/types/api'

export interface EmergencyAlertRow {
  id: string
  societyId: string
  flatId: string
  category: EmergencyCategory
  status: EmergencyAlertStatus
  raisedByUserId: string
  raisedByName: string
  raisedByMobile: string | null
  raisedAt: string
  note: string | null
  acknowledgedByName: string | null
  acknowledgedByMobile: string | null
  acknowledgedAt: string | null
  closedAt: string | null
  closingNote: string | null
  notifiedFamily: string[]
  history: TimelineEvent[]
}

/** A test/demo scenario: an alert raised in `societyId` once the clock passes `at` (epoch ms). */
export interface ScheduledAlert {
  societyId: string
  at: number
  category: EmergencyCategory
  note: string | null
}

export interface SosState {
  alerts: EmergencyAlertRow[]
  scheduled: ScheduledAlert[]
}

export function emptySosState(): SosState {
  return { alerts: [], scheduled: [] }
}
