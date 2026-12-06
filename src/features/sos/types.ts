import type { FlatRef, Instant, PageQuery, TimelineEvent, UUID } from '@/types/api'

/**
 * Emergency alerts (SOS): backend /api/v1/emergency-alerts (Flutter docs/API_INTEGRATION.md § "Emergency alerts (SOS)").
 * Since backend V16 the office reads every alert with EMERGENCY_ALERT_VIEW and acknowledges / resolves with
 * EMERGENCY_ALERT_MANAGE; resolving from the office needs a note. In list responses `history` is empty.
 */
export type EmergencyCategory = 'MEDICAL' | 'FIRE' | 'SECURITY' | 'LIFT_STUCK' | 'ANIMAL' | 'OTHER'

/** RAISED → ACKNOWLEDGED → RESPONDING → RESOLVED, or CANCELLED by the resident while open. */
export type EmergencyAlertStatus = 'RAISED' | 'ACKNOWLEDGED' | 'RESPONDING' | 'RESOLVED' | 'CANCELLED'

export const OPEN_ALERT_STATUSES: readonly EmergencyAlertStatus[] = ['RAISED', 'ACKNOWLEDGED', 'RESPONDING']

export interface AlertPerson {
  name: string
  mobile: string | null
}

export interface EmergencyAlert {
  id: UUID
  category: EmergencyCategory
  status: EmergencyAlertStatus
  flat: FlatRef
  raisedBy: AlertPerson
  raisedAt: Instant
  note: string | null
  acknowledgedBy: AlertPerson | null
  acknowledgedAt: Instant | null
  closedAt: Instant | null
  closingNote: string | null
  /** Family members told about the alert (names only). */
  notifiedFamily: string[]
  history: TimelineEvent[]
}

export interface EmergencyAlertListQuery extends PageQuery {
  /** true = RAISED, ACKNOWLEDGED or RESPONDING; false = closed; omitted = all. */
  active?: boolean
}

/** Admin resolve. The guard contract has `{ note? }`; the dashboard always sends a note (required in the UI). */
export interface ResolveAlertRequest {
  note: string
}
