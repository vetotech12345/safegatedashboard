import { Link, useParams } from 'react-router'
import { DetailList } from '@/components/feedback/DetailList'
import { ErrorState, InlineAlert, PageSkeleton } from '@/components/feedback/States'
import { StatusBadge } from '@/components/feedback/StatusBadge'
import { Timeline } from '@/components/feedback/Timeline'
import { PageHeader } from '@/components/layout/PageHeader'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { LiveIndicator } from '@/features/visitors/components/VisitorBits'
import { POLL } from '@/services/queryClient'
import { DELIVERY_CATEGORY_LABELS, DELIVERY_STATUS_LABELS, MOVEMENT_STATUS_LABELS, labelOf } from '@/types/labels'
import { formatDateTime, formatDuration, formatMobile } from '@/utils/format'
import { useDelivery } from '../hooks'
import { DeliveryApproval } from './DeliveriesPage'

export function DeliveryDetailPage() {
  const { id } = useParams()
  const delivery = useDelivery(id)
  if (delivery.isLoading) return <PageSkeleton />
  if (delivery.error || !delivery.data) return <ErrorState error={delivery.error} onRetry={() => delivery.refetch()} />
  const d = delivery.data
  return (
    <>
      <PageHeader
        title={`${d.company} delivery`}
        meta={<StatusBadge status={d.status} labels={DELIVERY_STATUS_LABELS} />}
        description={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {labelOf(DELIVERY_CATEGORY_LABELS, d.category)} for {d.flat.label}
            <LiveIndicator updatedAt={delivery.dataUpdatedAt} intervalSeconds={POLL.visitors / 1000} />
          </span>
        }
        backTo="/society/deliveries"
        backLabel="Deliveries"
      />
      {d.status === 'PENDING' && (
        <InlineAlert tone="warning" className="mb-4">Waiting for a resident of {d.flat.label} to respond in the mobile app.</InlineAlert>
      )}
      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader><CardTitle>Delivery</CardTitle></CardHeader>
          <CardContent>
            <div className="mb-5 grid gap-3 sm:grid-cols-2">
              <div className="rounded-lg border border-border p-3">
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Approval</p>
                <div className="mt-1.5"><DeliveryApproval delivery={d} /></div>
                <p className="mt-1.5 text-xs text-muted-foreground">
                  {d.requiresApproval ? (d.decidedAt ? `${d.decidedBy ?? 'Resident'} · ${formatDateTime(d.decidedAt)}` : 'Needs resident approval') : 'Category does not need approval'}
                </p>
              </div>
              <div className="rounded-lg border border-border p-3">
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Entry / exit</p>
                <div className="mt-1.5"><StatusBadge status={d.movementStatus} labels={MOVEMENT_STATUS_LABELS} /></div>
                <p className="mt-1.5 text-xs text-muted-foreground">{d.entryAt ? `Inside for ${formatDuration(d.entryAt, d.exitAt)}` : 'Not entered'}</p>
              </div>
            </div>
            <DetailList
              items={[
                { label: 'Agent', value: d.agentName ?? '—' },
                { label: 'Agent mobile', value: d.agentMobile ? formatMobile(d.agentMobile) : '—' },
                { label: 'Flat', value: <Link to={`/society/flats/${d.flat.id}`} className="font-medium text-primary hover:underline">{d.flat.label}</Link> },
                { label: 'Gate', value: d.gate?.name ?? '—' },
                { label: 'Packages', value: d.packageCount },
                { label: 'Arrived', value: formatDateTime(d.requestedAt) },
                { label: 'Entry', value: formatDateTime(d.entryAt) },
                { label: 'Exit', value: formatDateTime(d.exitAt) },
                ...(d.notes ? [{ label: 'Notes', value: d.notes, full: true }] : []),
              ]}
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Status history</CardTitle>
              <CardDescription>Recorded by the backend; cannot be edited.</CardDescription>
            </div>
          </CardHeader>
          <CardContent><Timeline events={d.history} /></CardContent>
        </Card>
      </div>
    </>
  )
}
