import { ArrowRightLeft, Check, DoorOpen, LogOut, Pencil, ShieldOff, X } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/feedback/ConfirmDialog'
import { DetailList } from '@/components/feedback/DetailList'
import { EmptyState, ErrorState, InlineAlert, ListSkeleton, PageSkeleton } from '@/components/feedback/States'
import { StatusBadge } from '@/components/feedback/StatusBadge'
import { PageHeader } from '@/components/layout/PageHeader'
import { Avatar } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { AccountStatusDialog } from '@/features/users/components/AccountStatusDialog'
import { useVisitors } from '@/features/visitors/hooks'
import { useAccess } from '@/hooks/useAccess'
import { errorMessage } from '@/services/apiError'
import { OCCUPANCY_LABELS, RESIDENT_STATUS_LABELS, VISITOR_STATUS_LABELS, labelOf } from '@/types/labels'
import { formatDate, formatDateTime, formatMobile, formatRelative } from '@/utils/format'
import { EditResidentDialog, EndResidencyDialog, TransferDialog } from '../components/ResidentDialogs'
import { useApproveResident, useRejectResident, useResident, useResidents } from '../hooks'

export function ResidentDetailPage() {
  const { id } = useParams()
  const { isSuperAdmin, can } = useAccess()
  const resident = useResident(id)
  const r = resident.data
  // Every flat membership of the same person (search by mobile, then match the user id).
  const memberships = useResidents({ q: r?.mobile, size: 50 }, { enabled: !!r })
  const visitors = useVisitors({ flatId: r?.flat.id, scope: 'HISTORY', size: 5 }, { enabled: !!r, poll: false })
  const approve = useApproveResident()
  const reject = useRejectResident()
  const [dialog, setDialog] = useState<'edit' | 'transfer' | 'end' | 'reject' | 'account' | null>(null)

  if (resident.isLoading) return <PageSkeleton />
  if (resident.error || !r) return <ErrorState error={resident.error} onRetry={() => resident.refetch()} />

  const otherFlats = (memberships.data?.content ?? []).filter((m) => m.userId === r.userId && m.id !== r.id)

  return (
    <>
      <PageHeader
        title={r.name || 'Resident'}
        meta={<StatusBadge status={r.status} labels={RESIDENT_STATUS_LABELS} />}
        description={`${r.flat.label} · ${labelOf(OCCUPANCY_LABELS, r.occupancy)}${r.primary ? ' · Primary resident' : ''}`}
        backTo={r.status === 'PENDING' ? '/society/residents/pending' : '/society/residents'}
        backLabel="Residents"
        actions={
          <>
            {can('RESIDENT_APPROVE') && r.status === 'PENDING' && (
              <>
                <Button variant="outline" onClick={() => setDialog('reject')}><X className="text-danger" /> Reject</Button>
                <Button
                  loading={approve.isPending}
                  onClick={() => approve.mutate(r.id, { onSuccess: () => toast.success(`${r.name} approved for ${r.flat.label}`), onError: (e) => toast.error(errorMessage(e)) })}
                >
                  <Check /> Approve
                </Button>
              </>
            )}
            {can('RESIDENT_EDIT') && (r.status === 'ACTIVE' || r.status === 'PENDING') && (
              <Button variant="outline" onClick={() => setDialog('edit')}><Pencil /> Edit</Button>
            )}
            {r.status === 'ACTIVE' && can('RESIDENT_EDIT') && (
              <Button variant="outline" onClick={() => setDialog('transfer')}><ArrowRightLeft /> Transfer</Button>
            )}
            {r.status === 'ACTIVE' && can('RESIDENT_DELETE') && (
              <Button variant="outline" onClick={() => setDialog('end')}><LogOut /> Move out</Button>
            )}
            {isSuperAdmin && (
              <Button variant="outline" onClick={() => setDialog('account')}><ShieldOff /> Account status</Button>
            )}
          </>
        }
      />

      {r.status === 'PENDING' && (
        <InlineAlert tone="warning" title="Waiting for approval" className="mb-4">
          Requested {formatRelative(r.createdAt)} by the owner of {r.flat.label}. Approving lets {r.name} sign in to the resident app.
        </InlineAlert>
      )}

      <div className="grid gap-4 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          <Card>
            <CardHeader>
              <div className="flex items-center gap-3">
                <Avatar name={r.name} size="lg" />
                <div>
                  <CardTitle>Contact</CardTitle>
                  <CardDescription>Personal data — shown only to administrators of this society.</CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <DetailList
                items={[
                  { label: 'Mobile', value: formatMobile(r.mobile) },
                  { label: 'Email', value: r.email ?? 'Not provided' },
                ]}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Membership</CardTitle></CardHeader>
            <CardContent>
              <DetailList
                items={[
                  { label: 'Flat', value: <Link className="font-medium text-primary hover:underline" to={`/society/flats/${r.flat.id}`}>{r.flat.label}</Link> },
                  { label: 'Owner or tenant', value: labelOf(OCCUPANCY_LABELS, r.occupancy) },
                  { label: 'Primary resident', value: r.primary ? 'Yes' : 'No' },
                  { label: 'Status', value: <StatusBadge status={r.status} labels={RESIDENT_STATUS_LABELS} /> },
                  { label: 'Start date', value: formatDate(r.startDate) },
                  { label: 'End date', value: r.endDate ? formatDate(r.endDate) : '—' },
                  { label: 'Approved', value: formatDateTime(r.approvedAt) },
                  { label: 'Record created', value: formatDateTime(r.createdAt) },
                  ...(r.endReason ? [{ label: r.status === 'REJECTED' ? 'Rejection reason' : 'End reason', value: r.endReason, full: true }] : []),
                ]}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>Family members</CardTitle>
                <CardDescription>Household members added by the resident in the mobile app (no login).</CardDescription>
              </div>
            </CardHeader>
            <div className="pb-2 pt-3">
              {r.familyMembers.length === 0 ? (
                <EmptyState title="No family members added" className="py-6" />
              ) : (
                <ul className="divide-y divide-border">
                  {r.familyMembers.map((m) => (
                    <li key={m.id} className="flex items-center gap-3 px-5 py-2.5">
                      <Avatar name={m.name} size="sm" />
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium text-heading">{m.name}</span>
                        <span className="text-xs text-muted-foreground">{m.relation}{m.mobile ? ` · ${formatMobile(m.mobile)}` : ''}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              <p className="px-5 pb-2 pt-1 text-xs text-muted-foreground">Administrators cannot edit family members yet (no backend endpoint).</p>
            </div>
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Flat assignments</CardTitle></CardHeader>
            <div className="pb-2 pt-3">
              {memberships.isLoading ? (
                <ListSkeleton rows={2} />
              ) : (
                <ul className="divide-y divide-border">
                  <li className="flex items-center justify-between gap-2 px-5 py-2.5">
                    <span className="text-sm font-medium text-heading">{r.flat.label} <span className="font-normal text-muted-foreground">(this record)</span></span>
                    <StatusBadge status={r.status} labels={RESIDENT_STATUS_LABELS} />
                  </li>
                  {otherFlats.map((m) => (
                    <li key={m.id}>
                      <Link to={`/society/residents/${m.id}`} className="flex items-center justify-between gap-2 px-5 py-2.5 hover:bg-surface-muted/60">
                        <span className="text-sm text-heading">{m.flat.label} · {labelOf(OCCUPANCY_LABELS, m.occupancy)}</span>
                        <StatusBadge status={m.status} labels={RESIDENT_STATUS_LABELS} />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>Activity summary</CardTitle>
                <CardDescription>Recent visitors to {r.flat.label}</CardDescription>
              </div>
            </CardHeader>
            <div className="pb-2 pt-3">
              {visitors.isLoading ? (
                <ListSkeleton rows={3} />
              ) : !visitors.data?.content.length ? (
                <EmptyState icon={<DoorOpen className="size-5" />} title="No visitors recorded." className="py-6" />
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
              <p className="px-5 pb-2 pt-1 text-xs text-muted-foreground">A per-resident activity feed is not available from the backend yet.</p>
            </div>
          </Card>
        </div>
      </div>

      <EditResidentDialog resident={r} open={dialog === 'edit'} onOpenChange={(o) => setDialog(o ? 'edit' : null)} />
      <TransferDialog resident={r} open={dialog === 'transfer'} onOpenChange={(o) => setDialog(o ? 'transfer' : null)} />
      <EndResidencyDialog resident={r} open={dialog === 'end'} onOpenChange={(o) => setDialog(o ? 'end' : null)} />
      <ConfirmDialog
        open={dialog === 'reject'}
        onOpenChange={(o) => setDialog(o ? 'reject' : null)}
        title={`Reject ${r.name}?`}
        description={`The request for ${r.flat.label} is closed. This cannot be undone.`}
        confirmLabel="Reject request"
        destructive
        reasonLabel="Reason"
        loading={reject.isPending}
        onConfirm={(reason) =>
          reject.mutate({ id: r.id, reason }, { onSuccess: () => { toast.success('Request rejected'); setDialog(null) }, onError: (e) => toast.error(errorMessage(e)) })
        }
      />
      <AccountStatusDialog userId={r.userId} name={r.name} open={dialog === 'account'} onOpenChange={(o) => setDialog(o ? 'account' : null)} />
    </>
  )
}
