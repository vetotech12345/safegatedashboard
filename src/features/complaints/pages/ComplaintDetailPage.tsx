import { Lock, MessageSquare, Send } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { toast } from 'sonner'
import { DetailList } from '@/components/feedback/DetailList'
import { ErrorState, PageSkeleton } from '@/components/feedback/States'
import { StatusBadge } from '@/components/feedback/StatusBadge'
import { Timeline } from '@/components/feedback/Timeline'
import { PageHeader } from '@/components/layout/PageHeader'
import { Avatar } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/dialog'
import { Label, Textarea } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { useAccess } from '@/hooks/useAccess'
import { errorMessage, toApiError } from '@/services/apiError'
import { COMPLAINT_CATEGORY_LABELS, COMPLAINT_STATUS_LABELS, labelOf } from '@/types/labels'
import { cn } from '@/utils/cn'
import { formatDateTime, formatDuration } from '@/utils/format'
import { AssignmentCard } from '../components/AssignmentCard'
import { useAddComplaintComment, useChangeComplaintStatus, useComplaint } from '../hooks'
import { COMPLAINT_TRANSITIONS, type ComplaintStatus } from '../types'

const ACTION_LABEL: Record<ComplaintStatus, string> = {
  OPEN: 'Reopen',
  IN_PROGRESS: 'Start work',
  RESOLVED: 'Mark resolved',
  CLOSED: 'Close',
}

export function ComplaintDetailPage() {
  const { id = '' } = useParams()
  const complaint = useComplaint(id)
  const changeStatus = useChangeComplaintStatus(id)
  const addComment = useAddComplaintComment(id)
  const [target, setTarget] = useState<ComplaintStatus | null>(null)
  const [remarks, setRemarks] = useState('')
  const [comment, setComment] = useState('')
  const [internal, setInternal] = useState(false)
  // Status changes and comments need COMPLAINT_EDIT; everyone on this page may read (COMPLAINT_VIEW).
  const canWork = useAccess().can('COMPLAINT_EDIT')

  if (complaint.isLoading) return <PageSkeleton />
  if (complaint.error || !complaint.data) return <ErrorState error={complaint.error} onRetry={() => complaint.refetch()} />
  const c = complaint.data
  const next = COMPLAINT_TRANSITIONS[c.status]

  const submitStatus = () =>
    target &&
    changeStatus.mutate(
      { status: target, remarks: remarks.trim() || null },
      {
        onSuccess: () => {
          toast.success(`Complaint ${COMPLAINT_STATUS_LABELS[target].toLowerCase()}`, { description: 'Residents of the flat are notified.' })
          setTarget(null)
          setRemarks('')
        },
        onError: (e) => {
          const err = toApiError(e)
          toast.error(err.message)
          if (err.kind === 'conflict') complaint.refetch()
        },
      },
    )

  return (
    <>
      <PageHeader
        title={c.title}
        meta={<StatusBadge status={c.status} labels={COMPLAINT_STATUS_LABELS} />}
        description={`${c.ticketNumber} · ${labelOf(COMPLAINT_CATEGORY_LABELS, c.category)} · ${c.flat.label}`}
        backTo="/society/complaints"
        backLabel="Complaints"
        actions={
          canWork && next.length > 0
            ? next.map((s) => (
                <Button key={s} variant={s === 'RESOLVED' ? 'success' : s === 'CLOSED' ? 'outline' : 'default'} onClick={() => setTarget(s)}>
                  {ACTION_LABEL[s]}
                </Button>
              ))
            : undefined
        }
      />

      <div className="grid gap-4 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          <Card>
            <CardHeader><CardTitle>Details</CardTitle></CardHeader>
            <CardContent>
              <p className="whitespace-pre-line text-sm leading-relaxed text-heading">{c.description}</p>
              {c.attachments.length > 0 && (
                <div className="mt-4">
                  <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">Attachments</p>
                  <div className="flex flex-wrap gap-3">
                    {c.attachments.map((url, i) => (
                      <a key={url} href={url} target="_blank" rel="noopener noreferrer" className="block overflow-hidden rounded-lg border border-border hover:ring-2 hover:ring-primary/40">
                        <img src={url} alt={`Attachment ${i + 1} of ${c.ticketNumber}`} className="h-28 w-40 object-cover" loading="lazy" />
                      </a>
                    ))}
                  </div>
                  <p className="mt-1.5 text-xs text-muted-foreground">Image links expire after about an hour; reload the page if one stops opening.</p>
                </div>
              )}
              <DetailList
                className="mt-6"
                items={[
                  { label: 'Flat', value: <Link className="font-medium text-primary hover:underline" to={`/society/flats/${c.flat.id}`}>{c.flat.label}</Link> },
                  { label: 'Raised by', value: c.raisedBy.name },
                  { label: 'Raised', value: formatDateTime(c.createdAt) },
                  { label: 'Last update', value: formatDateTime(c.updatedAt) },
                  { label: 'Resolved', value: c.resolvedAt ? `${formatDateTime(c.resolvedAt)} · after ${formatDuration(c.createdAt, c.resolvedAt)}` : '—' },
                  { label: 'Closed', value: formatDateTime(c.closedAt) },
                ]}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>Comments</CardTitle>
                <CardDescription>Public comments are visible to the residents of {c.flat.label}. Internal notes are for society staff only.</CardDescription>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {c.comments.length === 0 && <p className="text-sm text-muted-foreground">No comments yet.</p>}
              <ul className="space-y-3">
                {c.comments.map((cm) => (
                  <li key={cm.id} className={cn('flex gap-3 rounded-lg border p-3', cm.internal ? 'border-warning/30 bg-warning-soft/40' : 'border-border')}>
                    <Avatar name={cm.authorName} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center gap-2 text-sm">
                        <span className="font-medium text-heading">{cm.authorName}</span>
                        <span className="text-xs text-muted-foreground">{formatDateTime(cm.createdAt)}</span>
                        {cm.internal && <Badge tone="warning"><Lock className="size-3" /> Internal</Badge>}
                      </p>
                      <p className="mt-1 whitespace-pre-line text-sm text-foreground">{cm.body}</p>
                    </div>
                  </li>
                ))}
              </ul>
              {canWork && (
              <form
                className="space-y-2 border-t border-border pt-4"
                onSubmit={(e) => {
                  e.preventDefault()
                  if (!comment.trim()) return
                  addComment.mutate(
                    { body: comment.trim(), internal },
                    { onSuccess: () => { setComment(''); toast.success(internal ? 'Internal note added' : 'Comment posted') }, onError: (err) => toast.error(errorMessage(err)) },
                  )
                }}
              >
                <Label htmlFor="new-comment">Add a comment</Label>
                <Textarea id="new-comment" rows={3} maxLength={1000} value={comment} onChange={(e) => setComment(e.target.value)} placeholder={internal ? 'Visible to administrators only' : 'Visible to the residents of the flat'} />
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label className="flex items-center gap-2 text-sm">
                    <Switch checked={internal} onCheckedChange={setInternal} aria-label="Internal note" />
                    Internal note
                  </label>
                  <Button type="submit" size="sm" loading={addComment.isPending} disabled={!comment.trim()}>
                    {internal ? <MessageSquare /> : <Send />} {internal ? 'Add note' : 'Post comment'}
                  </Button>
                </div>
              </form>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-4">
          <AssignmentCard key={`${c.assignedTo?.id ?? ''}|${c.adminRemarks ?? ''}`} complaint={c} />
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Status history</CardTitle>
                <CardDescription>Server timestamps; cannot be edited.</CardDescription>
              </div>
            </CardHeader>
            <CardContent><Timeline events={c.history} /></CardContent>
          </Card>
        </div>
      </div>

      <Dialog open={!!target} onOpenChange={(o) => !o && setTarget(null)}>
        <DialogContent title={target ? `${ACTION_LABEL[target]}: ${c.ticketNumber}` : ''} description={target ? `Status changes from ${COMPLAINT_STATUS_LABELS[c.status]} to ${COMPLAINT_STATUS_LABELS[target]}. Residents of ${c.flat.label} are notified.` : undefined} size="sm">
          <form onSubmit={(e) => { e.preventDefault(); submitStatus() }} className="space-y-1.5">
            <Label htmlFor="status-remarks">Remarks <span className="font-normal text-muted-foreground">(optional)</span></Label>
            <Textarea id="status-remarks" rows={3} maxLength={500} value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder={target === 'RESOLVED' ? 'What was done?' : 'Add a note for the resident'} />
            <DialogFooter>
              <Button variant="outline" onClick={() => setTarget(null)}>Cancel</Button>
              <Button type="submit" loading={changeStatus.isPending}>{target ? ACTION_LABEL[target] : 'Save'}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}
