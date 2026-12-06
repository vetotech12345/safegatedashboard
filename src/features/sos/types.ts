import type { FlatRef, Instant, PageQuery, TimelineEvent, UUID } from '@/types/api'

/**
 * Emergency alerts (SOS). Mirrors the PROPOSED contract in the Flutter app
 * (mygateappflutter docs/API_INTEGRATION.md § "Emergency alerts (SOS)"). The backend has no such endpoint yet;
 * admin access to the list and to acknowledge / resolve is a further proposal (docs/audit-dashboard.md C5).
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
