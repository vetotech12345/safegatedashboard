import { Eye, EyeOff, Lock } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { DetailList } from '@/components/feedback/DetailList'
import { ErrorState, InlineAlert, PageSkeleton } from '@/components/feedback/States'
import { StatusBadge } from '@/components/feedback/StatusBadge'
import { Timeline } from '@/components/feedback/Timeline'
import { PageHeader } from '@/components/layout/PageHeader'
import { Avatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { POLL } from '@/services/queryClient'
import { VISITOR_SOURCE_LABELS, VISITOR_STATUS_LABELS, VISITOR_TYPE_LABELS, labelOf } from '@/types/labels'
import { formatDateTime, formatDuration, formatMobile } from '@/utils/format'
import { ApprovalBadge, LiveIndicator, MovementBadge } from '../components/VisitorBits'
import { useVisitor } from '../hooks'

export function VisitorDetailPage() {
  const { id } = useParams()
  const visitor = useVisitor(id)
  const [showCode, setShowCode] = useState(false)

  if (visitor.isLoading) return <PageSkeleton />
  if (visitor.error || !visitor.data) return <ErrorState error={visitor.error} onRetry={() => visitor.refetch()} />
  const v = visitor.data
  const invite = v.source === 'INVITATION'

  return (
    <>
      <PageHeader
        title={v.name}
        meta={<StatusBadge status={v.status} labels={VISITOR_STATUS_LABELS} />}
        description={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {labelOf(VISITOR_TYPE_LABELS, v.type)} · visiting {v.flat.label}
            <LiveIndicator updatedAt={visitor.dataUpdatedAt} intervalSeconds={POLL.visitors / 1000} />
          </span>
        }
        backTo="/society/visitors"
        backLabel="Visitors"
      />

      <InlineAlert className="mb-4" title="Read-only for administrators">
        Residents approve or reject visitors and guards record entry and exit in the MyGateApp mobile app. The dashboard
        cannot change a visitor's status.
      </InlineAlert>

      <div className="grid gap-4 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          <Card>
            <CardHeader>
              <div className="flex items-center gap-3">
                <Avatar name={v.name} src={v.photoUrl} size="lg" />
                <div>
                  <CardTitle>Visit</CardTitle>
                  <CardDescription>{labelOf(VISITOR_SOURCE_LABELS, v.source)}{v.createdBy ? ` · created by ${v.createdBy}` : ''}</CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <div className="mb-5 grid gap-3 sm:grid-cols-2">
                <div className="rounded-lg border border-border p-3">
                  <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Approval</p>
                  <div className="mt-1.5"><ApprovalBadge visitor={v} /></div>
                  <p className="mt-1.5 text-xs text-muted-foreground">
                    {v.decidedAt ? `${v.decidedBy ?? 'Resident'} · ${formatDateTime(v.decidedAt)}` : 'Waiting for the resident'}
                  </p>
                </div>
                <div className="rounded-lg border border-border p-3">
                  <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Movement</p>
                  <div className="mt-1.5"><MovementBadge visitor={v} /></div>
                  <p className="mt-1.5 text-xs text-muted-foreground">
                    {v.entryAt ? (v.exitAt ? `Inside for ${formatDuration(v.entryAt, v.exitAt)}` : `Inside for ${formatDuration(v.entryAt)}`) : 'Not entered yet'}
                  </p>
                </div>
              </div>
              <DetailList
                items={[
                  { label: 'Mobile', value: formatMobile(v.mobile) },
                  { label: 'Flat', value: <Link to={`/society/flats/${v.flat.id}`} className="font-medium text-primary hover:underline">{v.flat.label}</Link> },
                  { label: 'Purpose', value: v.purpose ?? '—' },
                  { label: 'Gate', value: v.gate?.name ?? '—' },
                  { label: 'Vehicle', value: v.vehicleNumber ?? '—' },
                  { label: 'Guests', value: v.guestCount },
                  { label: 'Requested', value: formatDateTime(v.requestedAt) },
                  { label: 'Entry', value: formatDateTime(v.entryAt) },
                  { label: 'Exit', value: formatDateTime(v.exitAt) },
                  ...(v.rejectionReason ? [{ label: 'Rejection reason', value: v.rejectionReason, full: true }] : []),
                  ...(v.notes ? [{ label: 'Notes', value: v.notes, full: true }] : []),
                ]}
              />
            </CardContent>
          </Card>

          {invite && (
            <Card>
              <CardHeader><CardTitle>Invitation</CardTitle></CardHeader>
              <CardContent>
                <DetailList
                  items={[
                    { label: 'Valid from', value: formatDateTime(v.validFrom) },
                    { label: 'Valid until', value: formatDateTime(v.validUntil) },
                    {
                      label: 'Pass code',
                      value: v.passCode ? (
                        <span className="flex items-center gap-2">
                          <span className="font-mono tracking-widest">{showCode ? v.passCode : `••••${v.passCode.slice(-2)}`}</span>
                          <Button variant="ghost" size="icon-sm" onClick={() => setShowCode((s) => !s)} aria-label={showCode ? 'Hide pass code' : 'Show pass code'}>
                            {showCode ? <EyeOff /> : <Eye />}
                          </Button>
                        </span>
                      ) : (
                        <span className="flex items-center gap-1 text-muted-foreground"><Lock className="size-3.5" /> Hidden</span>
                      ),
                    },
                    { label: 'Invited by', value: v.createdBy ?? '—' },
                  ]}
                />
              </CardContent>
            </Card>
          )}
        </div>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Status history</CardTitle>
              <CardDescription>Recorded by the backend; cannot be edited.</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <Timeline events={v.history} />
          </CardContent>
        </Card>
      </div>
    </>
  )
}
