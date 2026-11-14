import { Pencil, UserPlus } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { DetailList } from '@/components/feedback/DetailList'
import { EmptyState, ErrorState, ListSkeleton, PageSkeleton } from '@/components/feedback/States'
import { StatusBadge } from '@/components/feedback/StatusBadge'
import { PageHeader } from '@/components/layout/PageHeader'
import { Avatar } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { useTowers } from '@/features/towers/hooks'
import { useVisitors } from '@/features/visitors/hooks'
import { OCCUPANCY_LABELS, RESIDENT_STATUS_LABELS, VISITOR_STATUS_LABELS, labelOf } from '@/types/labels'
import { formatDate, formatDateTime, formatRelative } from '@/utils/format'
import { FlatFormDialog } from '../components/FlatFormDialog'
import { useFlat, useFlatHistory } from '../hooks'

export function FlatDetailPage() {
  const { id } = useParams()
  const flat = useFlat(id)
  const history = useFlatHistory(id)
  const towers = useTowers()
  const visitors = useVisitors({ flatId: id, scope: 'HISTORY', size: 6 }, { enabled: !!id })
  const [editing, setEditing] = useState(false)

  if (flat.isLoading) return <PageSkeleton />
  if (flat.error || !flat.data) return <ErrorState error={flat.error} onRetry={() => flat.refetch()} />
  const f = flat.data
  const occupants = f.occupants ?? []

  return (
    <>
      <PageHeader
        title={`Flat ${f.label}`}
        meta={<StatusBadge status={f.status} />}
        description={`${f.towerName}${f.wingName ? ` · ${f.wingName} wing` : ''} · ${f.floorNumber === 0 ? 'Ground floor' : `Floor ${f.floorNumber}`}`}
        backTo="/society/flats"
        backLabel="All flats"
        actions={
          <>
            <Button variant="outline" onClick={() => setEditing(true)}><Pencil /> Edit</Button>
            <Button asChild disabled={f.status !== 'ACTIVE'}>
              <Link to={`/society/residents?new=1&flatId=${f.id}`}><UserPlus /> Add resident</Link>
            </Button>
          </>
        }
      />
      <div className="grid gap-4 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          <Card>
            <CardHeader><CardTitle>Current occupants</CardTitle></CardHeader>
            <div className="pb-2 pt-3">
              {occupants.length === 0 ? (
                <EmptyState title="This flat is vacant" description="Add a resident to assign the flat." className="py-8" />
              ) : (
                <ul className="divide-y divide-border">
                  {occupants.map((o) => (
                    <li key={o.membershipId}>
                      <Link to={`/society/residents/${o.membershipId}`} className="flex items-center gap-3 px-5 py-3 hover:bg-surface-muted/60">
                        <Avatar name={o.name} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium text-heading">{o.name || 'Name not set'}</span>
                          <span className="text-xs text-muted-foreground">{labelOf(OCCUPANCY_LABELS, o.occupancy)}{o.primary ? ' · Primary resident' : ''}</span>
                        </span>
                        <StatusBadge status={o.status} labels={RESIDENT_STATUS_LABELS} />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Card>

          <Card>
            <CardHeader><CardTitle>Occupancy history</CardTitle></CardHeader>
            <div className="pb-2 pt-3">
              {history.isLoading ? (
                <ListSkeleton rows={3} />
              ) : history.error ? (
                <ErrorState error={history.error} onRetry={() => history.refetch()} compact />
              ) : !history.data?.length ? (
                <EmptyState title="No residents have lived here yet." className="py-8" />
              ) : (
                <div className="scrollbar-thin overflow-x-auto">
                  <table className="w-full min-w-[520px] text-sm">
                    <thead>
                      <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                        <th className="px-5 py-2 font-semibold">Resident</th>
                        <th className="px-3 py-2 font-semibold">Type</th>
                        <th className="px-3 py-2 font-semibold">From</th>
                        <th className="px-3 py-2 font-semibold">To</th>
                        <th className="px-5 py-2 font-semibold">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {history.data.map((h) => (
                        <tr key={h.membershipId}>
                          <td className="px-5 py-2.5 text-heading">{h.name || '—'}{h.endReason && <span className="block text-xs text-muted-foreground">{h.endReason}</span>}</td>
                          <td className="px-3 py-2.5">{labelOf(OCCUPANCY_LABELS, h.occupancy)}</td>
                          <td className="px-3 py-2.5">{formatDate(h.startDate)}</td>
                          <td className="px-3 py-2.5">{h.endDate ? formatDate(h.endDate) : h.status === 'ACTIVE' ? 'Present' : '—'}</td>
                          <td className="px-5 py-2.5"><StatusBadge status={h.status} labels={RESIDENT_STATUS_LABELS} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Details</CardTitle></CardHeader>
            <CardContent>
              <DetailList
                columns={1}
                items={[
                  { label: 'Tower', value: `${f.towerName} (${f.towerCode})` },
                  { label: 'Wing', value: f.wingName ?? 'None' },
                  { label: 'Floor', value: f.floorNumber === 0 ? 'Ground' : f.floorNumber },
                  { label: 'Type', value: f.flatType ?? '—' },
                  { label: 'Area', value: f.areaSqft ? `${f.areaSqft} sq ft` : '—' },
                  { label: 'Created', value: formatDateTime(f.createdAt) },
                ]}
              />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Recent visitors</CardTitle>
              <Link to={`/society/visitors?flatId=${f.id}`} className="text-sm font-medium text-primary hover:underline">View all</Link>
            </CardHeader>
            <div className="pb-2 pt-3">
              {visitors.isLoading ? (
                <ListSkeleton rows={3} />
              ) : !visitors.data?.content.length ? (
                <EmptyState title="No visitors recorded." className="py-6" />
              ) : (
                <ul className="divide-y divide-border">
                  {visitors.data.content.map((v) => (
                    <li key={v.id}>
                      <Link to={`/society/visitors/${v.id}`} className="flex items-center justify-between gap-2 px-5 py-2.5 hover:bg-surface-muted/60">
                        <span className="min-w-0">
                          <span className="block truncate text-sm text-heading">{v.name}</span>
                          <span className="text-xs text-muted-foreground">{formatRelative(v.requestedAt)}</span>
                        </span>
                        <Badge tone="neutral">{labelOf(VISITOR_STATUS_LABELS, v.status)}</Badge>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Card>
        </div>
      </div>
      <FlatFormDialog flat={f} towers={towers.data ?? []} open={editing} onOpenChange={setEditing} />
    </>
  )
}
