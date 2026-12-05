import { Clock, DoorOpen, Package, Pencil, Power, Route, UserRound } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/feedback/ConfirmDialog'
import { DetailList } from '@/components/feedback/DetailList'
import { EmptyState, ErrorState, InlineAlert, ListSkeleton, PageSkeleton } from '@/components/feedback/States'
import { StatusBadge } from '@/components/feedback/StatusBadge'
import { PageHeader } from '@/components/layout/PageHeader'
import { Pagination } from '@/components/tables/Pagination'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { useAccess } from '@/hooks/useAccess'
import { errorMessage } from '@/services/apiError'
import { GUARD_PERMISSION_LABELS } from '@/types/labels'
import { formatDateTime, formatLocalTime, formatMobile, formatRelative } from '@/utils/format'
import { AssignGateDialog, EditGuardDialog } from '../components/GuardDialogs'
import { useGuard, useGuardActivity, useGuardAssignments, useUpdateGuardStatus } from '../hooks'
import { DutyBadge } from './GuardsPage'

const kindIcon = { VISITOR: UserRound, DELIVERY: Package, STAFF: DoorOpen, DUTY: Clock } as const
const kindLink = (kind: string, id: string | null) =>
  !id ? null : kind === 'VISITOR' ? `/society/visitors/${id}` : kind === 'DELIVERY' ? `/society/deliveries/${id}` : kind === 'STAFF' ? `/society/domestic-help/${id}` : null

export function GuardDetailPage() {
  const { id } = useParams()
  const guard = useGuard(id)
  const assignments = useGuardAssignments(id)
  const [activityPage, setActivityPage] = useState(0)
  const activity = useGuardActivity(id, activityPage, 15)
  const statusMutation = useUpdateGuardStatus()
  const [dialog, setDialog] = useState<'edit' | 'assign' | 'status' | null>(null)
  const { can } = useAccess()

  if (guard.isLoading) return <PageSkeleton />
  if (guard.error || !guard.data) return <ErrorState error={guard.error} onRetry={() => guard.refetch()} />
  const g = guard.data
  const a = g.assignment

  return (
    <>
      <PageHeader
        title={g.name}
        meta={<><StatusBadge status={g.status} /><DutyBadge guard={g} /></>}
        description={[g.employeeCode, g.agencyName].filter(Boolean).join(' · ') || 'Security guard'}
        backTo="/society/guards"
        backLabel="Security guards"
        actions={
          <>
            {can('GUARD_EDIT') && <Button variant="outline" onClick={() => setDialog('edit')}><Pencil /> Edit</Button>}
            {can('GUARD_EDIT') && <Button variant="outline" onClick={() => setDialog('status')}><Power /> {g.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}</Button>}
            {can('GUARD_ASSIGN') && <Button onClick={() => setDialog('assign')} disabled={g.status !== 'ACTIVE'}><Route /> {a ? 'Reassign gate' : 'Assign gate'}</Button>}
          </>
        }
      />
      {!a && g.status === 'ACTIVE' && (
        <InlineAlert tone="warning" title="No gate assigned" className="mb-4">
          The guard app needs a gate assignment: {g.name} cannot record visitors, deliveries or staff attendance until a gate is assigned.
        </InlineAlert>
      )}

      <div className="grid gap-4 xl:grid-cols-3">
        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Details</CardTitle></CardHeader>
            <CardContent>
              <DetailList
                columns={1}
                items={[
                  { label: 'Mobile', value: formatMobile(g.mobile) },
                  { label: 'Employee code', value: g.employeeCode ?? '—' },
                  { label: 'Agency', value: g.agencyName ?? '—' },
                  {
                    label: 'Permissions',
                    value: g.permissions.length ? <span className="flex flex-wrap gap-1">{g.permissions.map((p) => <Badge key={p}>{GUARD_PERMISSION_LABELS[p]}</Badge>)}</span> : 'None',
                  },
                  { label: 'Duty', value: `${g.onDuty ? 'On duty' : 'Off duty'}${g.dutyChangedAt ? ` since ${formatDateTime(g.dutyChangedAt)}` : ''}` },
                  { label: 'Registered', value: formatDateTime(g.createdAt) },
                ]}
              />
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Current assignment</CardTitle></CardHeader>
            <CardContent>
              {a ? (
                <DetailList
                  columns={1}
                  items={[
                    { label: 'Gate', value: a.gate.name },
                    { label: 'Shift', value: a.shiftName ?? '—' },
                    { label: 'Hours', value: a.shiftStart && a.shiftEnd ? `${formatLocalTime(a.shiftStart)} – ${formatLocalTime(a.shiftEnd)}` : '—' },
                    { label: 'Since', value: formatDateTime(a.validFrom) },
                  ]}
                />
              ) : (
                <p className="text-sm text-muted-foreground">Not assigned to a gate.</p>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Assignment history</CardTitle></CardHeader>
            <div className="pb-2 pt-3">
              {assignments.isLoading ? (
                <ListSkeleton rows={2} />
              ) : !assignments.data?.length ? (
                <EmptyState title="No assignments yet." className="py-6" />
              ) : (
                <ul className="divide-y divide-border">
                  {assignments.data.map((x) => (
                    <li key={x.id} className="px-5 py-2.5 text-sm">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-heading">{x.gate.name}</span>
                        {x.active ? <Badge tone="success">Current</Badge> : <Badge>Ended</Badge>}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {x.shiftLabel ?? 'No shift'} · {formatDateTime(x.validFrom)} – {x.validUntil ? formatDateTime(x.validUntil) : 'now'}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Card>
        </div>

        <Card className="xl:col-span-2">
          <CardHeader><CardTitle>Activity history</CardTitle></CardHeader>
          <div className="pt-3">
            {activity.isLoading ? (
              <ListSkeleton rows={6} />
            ) : activity.error ? (
              <ErrorState error={activity.error} onRetry={() => activity.refetch()} compact />
            ) : !activity.data?.content.length ? (
              <EmptyState title="No recorded activity" description="Visitor and delivery events, staff check-ins and shifts recorded by this guard appear here." className="py-10" />
            ) : (
              <>
                <ul className="divide-y divide-border">
                  {activity.data.content.map((item, i) => {
                    const Icon = kindIcon[item.kind as keyof typeof kindIcon] ?? Clock
                    const to = kindLink(item.kind, item.referenceId)
                    const body = (
                      <>
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-surface-muted text-muted-foreground"><Icon className="size-4" /></span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm text-heading">{item.title}</span>
                          <span className="text-xs text-muted-foreground">{formatDateTime(item.at)} · {formatRelative(item.at)}</span>
                        </span>
                      </>
                    )
                    return (
                      <li key={`${item.at}-${i}`}>
                        {to ? (
                          <Link to={to} className="flex items-center gap-3 px-5 py-2.5 hover:bg-surface-muted/60">{body}</Link>
                        ) : (
                          <div className="flex items-center gap-3 px-5 py-2.5">{body}</div>
                        )}
                      </li>
                    )
                  })}
                </ul>
                <Pagination page={activity.data.number} size={activity.data.size} totalElements={activity.data.totalElements} totalPages={activity.data.totalPages} onPageChange={setActivityPage} />
              </>
            )}
          </div>
        </Card>
      </div>

      <EditGuardDialog guard={g} open={dialog === 'edit'} onOpenChange={(o) => setDialog(o ? 'edit' : null)} />
      <AssignGateDialog guard={g} open={dialog === 'assign'} onOpenChange={(o) => setDialog(o ? 'assign' : null)} />
      <ConfirmDialog
        open={dialog === 'status'}
        onOpenChange={(o) => setDialog(o ? 'status' : null)}
        title={g.status === 'ACTIVE' ? `Deactivate ${g.name}?` : `Activate ${g.name}?`}
        description={g.status === 'ACTIVE' ? 'Inactive guards lose all gate access immediately.' : 'The guard can use the guard app again.'}
        confirmLabel={g.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}
        destructive={g.status === 'ACTIVE'}
        reasonLabel="Reason"
        loading={statusMutation.isPending}
        onConfirm={(reason) =>
          statusMutation.mutate(
            { id: g.id, body: { status: g.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE', reason: reason || null } },
            { onSuccess: () => { toast.success('Guard updated'); setDialog(null) }, onError: (e) => toast.error(errorMessage(e)) },
          )
        }
      />
    </>
  )
}
