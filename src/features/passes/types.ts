import type { FlatRef, GateRef, Instant, Page, PageQuery, TimelineEvent, UUID } from '@/types/api'

/**
 * Gate passes (items leaving a flat) and kid exit passes. Mirrors the PROPOSED contract in the Flutter app
 * (mygateappflutter docs/API_INTEGRATION.md § Gate passes, § Kid exit passes). The backend has none of it yet, and the
 * contract only gives residents (their flats) and guards (the society) read access: admin read access is a proposal
 * (docs/MISSING_BACKEND_APIS.md #16). The dashboard only reads these records.
 */

export interface PassPerson {
  name: string
  mobile: string | null
}

export type GatePassPurpose = 'SHIFTING' | 'REPAIR' | 'SALE' | 'DONATION' | 'OTHER'
/** ACTIVE → EXITED or REJECTED (one use); ACTIVE → CANCELLED (resident) or EXPIRED (window ended unused). */
export type GatePassStatus = 'ACTIVE' | 'EXITED' | 'REJECTED' | 'CANCELLED' | 'EXPIRED'

export interface GatePass {
  id: UUID
  code: string
  flat: FlatRef
  purpose: GatePassPurpose
  items: { name: string; quantity: number }[]
  carrier: PassPerson
  vehicleNumber: string | null
  validFrom: Instant
  validUntil: Instant
  status: GatePassStatus
  createdBy: PassPerson
  createdAt: Instant
  checkedAt: Instant | null
  checkedBy: string | null
  gate: GateRef | null
  rejectionReason: string | null
  history: TimelineEvent[]
}

/** ACTIVE → EXITED → RETURNED; ACTIVE → CANCELLED (parent) or EXPIRED (window ended unused). */
export type KidPassStatus = 'ACTIVE' | 'EXITED' | 'RETURNED' | 'CANCELLED' | 'EXPIRED'

export interface KidExitPass {
  id: UUID
  flat: FlatRef
  child: { memberId: string; name: string }
  validFrom: Instant
  validUntil: Instant
  status: KidPassStatus
  createdBy: PassPerson
  createdAt: Instant
  /** null = the child goes alone. */
  companion: string | null
  note: string | null
  exitAt: Instant | null
  exitGate: GateRef | null
  exitRecordedBy: string | null
  returnAt: Instant | null
  returnRecordedBy: string | null
  history: TimelineEvent[]
}

/** CURRENT: gate passes ACTIVE; kid passes ACTIVE + EXITED. PAST: everything else. The only server-side filter. */
export type PassScope = 'CURRENT' | 'PAST'

export interface PassListQuery extends PageQuery {
  scope: PassScope
}

export type GatePassPage = Page<GatePass>
export type KidPassPage = Page<KidExitPass>

/**
 * Browser-side filters (the contract has none of these). Dates are local `YYYY-MM-DD`, inclusive; a pass matches when
 * its validity window overlaps the range. `type` is the purpose for gate passes, ALONE / ACCOMPANIED for kid passes.
 */
export interface PassFilters {
  from?: string
  to?: string
  flatId?: string
  status?: string
  type?: string
  q?: string
}
