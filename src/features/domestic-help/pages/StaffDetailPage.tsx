import { Camera, Pencil, Power } from 'lucide-react'
import { useRef, useState } from 'react'
import { Link, useParams } from 'react-router'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/feedback/ConfirmDialog'
import { DetailList } from '@/components/feedback/DetailList'
import { EmptyState, ErrorState, ListSkeleton, PageSkeleton } from '@/components/feedback/States'
import { StatusBadge } from '@/components/feedback/StatusBadge'
import { PageHeader } from '@/components/layout/PageHeader'
import { Pagination } from '@/components/tables/Pagination'
import { Avatar } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { useAccess } from '@/hooks/useAccess'
import { errorMessage } from '@/services/apiError'
import { STAFF_CATEGORY_LABELS, labelOf } from '@/types/labels'
import { formatDate, formatDateTime, formatDuration, formatMobile, formatTime } from '@/utils/format'
import { StaffFormDialog } from '../components/StaffFormDialog'
import { useStaff, useStaffAttendance, useUpdateStaffStatus, useUploadStaffPhoto } from '../hooks'
import { PresenceBadge } from './StaffPage'

const MAX_PHOTO = 5 * 1024 * 1024

export function StaffDetailPage() {
  const { id } = useParams()
  const staff = useStaff(id)
  const [page, setPage] = useState(0)
  const attendance = useStaffAttendance(id, { page, size: 10 })
  const statusMutation = useUpdateStaffStatus()
  const upload = useUploadStaffPhoto()
  const fileRef = useRef<HTMLInputElement>(null)
  const [dialog, setDialog] = useState<'edit' | 'status' | null>(null)
  const { can } = useAccess()
  const canEdit = can('STAFF_EDIT')

  if (staff.isLoading) return <PageSkeleton />
  if (staff.error || !staff.data) return <ErrorState error={staff.error} onRetry={() => staff.refetch()} />
  const s = staff.data
  // The backend also lets whoever registered the person (STAFF_CREATE) add the first photo.
  const canPhoto = canEdit || (can('STAFF_CREATE') && !s.photoUrl)

  const onPhoto = (file: File | undefined) => {
    if (!file) return
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) return toast.error('Use a JPEG, PNG or WebP image.')
    if (file.size > MAX_PHOTO) return toast.error('The photo must be 5 MB or smaller.')
    upload.mutate({ id: s.id, file }, { onSuccess: () => toast.success('Photo updated'), onError: (e) => toast.error(errorMessage(e)) })
  }

  return (
    <>
      <PageHeader
        title={s.name}
        meta={<PresenceBadge staff={s} />}
        description={`${labelOf(STAFF_CATEGORY_LABELS, s.category)}${s.passNumber ? ` · Pass ${s.passNumber}` : ''}`}
        backTo="/society/domestic-help"
        backLabel="Domestic help"
        actions={
          canEdit && (
          <>
            <Button variant="outline" onClick={() => setDialog('status')}><Power /> {s.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}</Button>
            <Button onClick={() => setDialog('edit')}><Pencil /> Edit</Button>
          </>
          )
        }
      />
      <div className="grid gap-4 xl:grid-cols-3">
        <div className="space-y-4">
          <Card>
            <CardContent className="flex flex-col items-center pt-6 text-center">
              <div className="relative">
                <Avatar name={s.name} src={s.photoUrl} size="xl" />
                {canPhoto && (
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="absolute -bottom-1 -right-1 flex size-8 items-center justify-center rounded-full border border-border bg-surface shadow-sm hover:bg-surface-muted focus-visible:ring-2 focus-visible:ring-ring"
                  aria-label="Upload photo"
                  disabled={upload.isPending}
                >
                  <Camera className="size-4" />
                </button>
                )}
                <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => { onPhoto(e.target.files?.[0]); e.target.value = '' }} />
              </div>
              <p className="mt-3 font-semibold text-heading">{s.name}</p>
              <p className="text-sm text-muted-foreground">{labelOf(STAFF_CATEGORY_LABELS, s.category)}</p>
              {upload.isPending && <p className="mt-1 text-xs text-muted-foreground">Uploading…</p>}
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Profile</CardTitle></CardHeader>
            <CardContent>
              <DetailList
                columns={1}
                items={[
                  { label: 'Mobile', value: formatMobile(s.mobile) },
                  { label: 'Pass number', value: s.passNumber ?? '—' },
                  { label: 'Working since', value: formatDate(s.workingSince) },
                  { label: 'Account', value: <StatusBadge status={s.status} /> },
                  { label: 'Last check-in', value: formatDateTime(s.lastCheckInAt) },
                  { label: 'Last check-out', value: formatDateTime(s.lastCheckOutAt) },
                ]}
              />
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Assigned flats</CardTitle></CardHeader>
            <CardContent>
              {s.assignedFlats.length ? (
                <div className="flex flex-wrap gap-1.5">
                  {s.assignedFlats.map((f) => <Link key={f.id} to={`/society/flats/${f.id}`}><Badge tone="primary">{f.label}</Badge></Link>)}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">Not assigned to any flat.</p>
              )}
            </CardContent>
          </Card>
        </div>

        <Card className="xl:col-span-2">
          <CardHeader><CardTitle>Attendance history</CardTitle></CardHeader>
          <div className="pt-3">
            {attendance.isLoading ? (
              <ListSkeleton rows={6} />
            ) : attendance.error ? (
              <ErrorState error={attendance.error} onRetry={() => attendance.refetch()} compact />
            ) : !attendance.data?.content.length ? (
              <EmptyState title="No attendance recorded" description="Check-ins recorded by guards appear here." className="py-10" />
            ) : (
              <>
                <div className="scrollbar-thin overflow-x-auto">
                  <table className="w-full min-w-[560px] text-sm">
                    <thead>
                      <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                        <th className="px-5 py-2 font-semibold">Date</th>
                        <th className="px-3 py-2 font-semibold">In</th>
                        <th className="px-3 py-2 font-semibold">Out</th>
                        <th className="px-3 py-2 font-semibold">Duration</th>
                        <th className="px-5 py-2 font-semibold">Gate / guard</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {attendance.data.content.map((a) => (
                        <tr key={a.id}>
                          <td className="px-5 py-2.5 text-heading">{formatDate(a.checkInAt)}</td>
                          <td className="tabular px-3 py-2.5">{formatTime(a.checkInAt)}</td>
                          <td className="tabular px-3 py-2.5">{a.checkOutAt ? formatTime(a.checkOutAt) : <Badge tone="primary" dot>Inside</Badge>}</td>
                          <td className="tabular px-3 py-2.5">{formatDuration(a.checkInAt, a.checkOutAt)}</td>
                          <td className="px-5 py-2.5 text-xs text-muted-foreground">{a.gate?.name ?? '—'}{a.recordedBy ? ` · ${a.recordedBy}` : ''}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Pagination page={attendance.data.number} size={attendance.data.size} totalElements={attendance.data.totalElements} totalPages={attendance.data.totalPages} onPageChange={setPage} />
              </>
            )}
          </div>
        </Card>
      </div>

      <StaffFormDialog staff={s} open={dialog === 'edit'} onOpenChange={(o) => setDialog(o ? 'edit' : null)} />
      <ConfirmDialog
        open={dialog === 'status'}
        onOpenChange={(o) => setDialog(o ? 'status' : null)}
        title={s.status === 'ACTIVE' ? `Deactivate ${s.name}?` : `Activate ${s.name}?`}
        description={s.status === 'ACTIVE' ? 'Guards will no longer be able to check them in.' : 'Guards can check them in again.'}
        confirmLabel={s.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}
        destructive={s.status === 'ACTIVE'}
        reasonLabel="Reason"
        loading={statusMutation.isPending}
        onConfirm={(reason) =>
          statusMutation.mutate(
            { id: s.id, body: { status: s.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE', reason: reason || null } },
            { onSuccess: () => { toast.success('Staff member updated'); setDialog(null) }, onError: (e) => toast.error(errorMessage(e)) },
          )
        }
      />
    </>
  )
}
