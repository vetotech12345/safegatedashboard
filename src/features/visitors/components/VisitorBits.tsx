import { Radio } from 'lucide-react'
import { StatusBadge } from '@/components/feedback/StatusBadge'
import { Badge } from '@/components/ui/badge'
import { APPROVAL_STATUS_LABELS, MOVEMENT_STATUS_LABELS } from '@/types/labels'
import { formatTime } from '@/utils/format'
import type { Visitor } from '../types'

/** Approval and movement are separate in the backend and are always shown separately. */
export function ApprovalBadge({ visitor }: { visitor: Pick<Visitor, 'approvalStatus' | 'source'> }) {
  if (visitor.source === 'INVITATION' && visitor.approvalStatus === 'APPROVED') {
    return <Badge tone="accent" dot>Pre-approved</Badge>
  }
  return <StatusBadge status={visitor.approvalStatus} labels={APPROVAL_STATUS_LABELS} />
}

export function MovementBadge({ visitor }: { visitor: Pick<Visitor, 'movementStatus'> }) {
  return <StatusBadge status={visitor.movementStatus} labels={MOVEMENT_STATUS_LABELS} />
}

/** Shows that a list refreshes itself (polling). */
export function LiveIndicator({ updatedAt, intervalSeconds }: { updatedAt: number; intervalSeconds: number }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground" title={`Refreshes every ${intervalSeconds} seconds`}>
      <Radio className="size-3.5 text-success" aria-hidden />
      Live · updated {updatedAt ? formatTime(new Date(updatedAt)) : '—'}
    </span>
  )
}
