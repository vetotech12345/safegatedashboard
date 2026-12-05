import { AlertCircle, FileText, Pencil, Send, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/feedback/ConfirmDialog'
import { DetailList } from '@/components/feedback/DetailList'
import { ErrorState, InlineAlert, PageSkeleton } from '@/components/feedback/States'
import { StatusBadge } from '@/components/feedback/StatusBadge'
import { PageHeader } from '@/components/layout/PageHeader'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { useAccess } from '@/hooks/useAccess'
import { errorMessage } from '@/services/apiError'
import { NOTICE_CATEGORY_LABELS, labelOf } from '@/types/labels'
import { formatDateTime } from '@/utils/format'
import { AttachmentPicker } from '../components/AttachmentPicker'
import { useAttachToNotice, useDeleteNotice, useNotice, usePublishNotice } from '../hooks'

export function NoticeDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const notice = useNotice(id)
  const publish = usePublishNotice()
  const remove = useDeleteNotice()
  const attach = useAttachToNotice()
  const [dialog, setDialog] = useState<'publish' | 'delete' | null>(null)
  const [files, setFiles] = useState<File[]>([])
  const { can } = useAccess()

  if (notice.isLoading) return <PageSkeleton />
  if (notice.error || !notice.data) return <ErrorState error={notice.error} onRetry={() => notice.refetch()} />
  const n = notice.data
  const draft = n.status === 'DRAFT'
  // The backend also lets staff who may only create notices attach files to their own draft.
  const canAttach = can('NOTICE_EDIT') || (draft && can('NOTICE_CREATE'))

  const uploadFiles = async () => {
    for (const f of files) {
      try {
        await attach.mutateAsync({ id: n.id, file: f, name: f.name })
      } catch (e) {
        toast.error(`${f.name}: ${errorMessage(e)}`)
        return
      }
    }
    toast.success(files.length === 1 ? 'Attachment added' : `${files.length} attachments added`)
    setFiles([])
  }

  return (
    <>
      <PageHeader
        title={n.title}
        meta={<StatusBadge status={n.status} labels={{ DRAFT: 'Draft', PUBLISHED: 'Published' }} />}
        description={`${labelOf(NOTICE_CATEGORY_LABELS, n.category)} · ${n.audience}`}
        backTo="/society/notices"
        backLabel="Notices"
        actions={
          <>
            {can('NOTICE_DELETE') && <Button variant="outline" onClick={() => setDialog('delete')}><Trash2 /> Delete</Button>}
            {can('NOTICE_EDIT') && <Button variant="outline" asChild><Link to={`/society/notices/${n.id}/edit`}><Pencil /> Edit</Link></Button>}
            {draft && can('NOTICE_PUBLISH') && <Button onClick={() => setDialog('publish')}><Send /> Publish</Button>}
          </>
        }
      />
      {draft && <InlineAlert className="mb-4" title="Draft">Only staff who work on notices can see this notice until it is published.</InlineAlert>}

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader><CardTitle>Preview</CardTitle></CardHeader>
          <CardContent>
            <article className="rounded-xl border border-border bg-background p-5">
              <div className="flex flex-wrap items-center gap-2">
                <Badge>{labelOf(NOTICE_CATEGORY_LABELS, n.category)}</Badge>
                {n.important && <Badge tone="danger"><AlertCircle className="size-3" /> Important</Badge>}
              </div>
              <h2 className="mt-3 text-lg font-semibold">{n.title}</h2>
              <p className="mt-1 text-xs text-muted-foreground">{n.postedBy} · {n.publishedAt ? formatDateTime(n.publishedAt) : 'Not published yet'}</p>
              <p className="mt-4 whitespace-pre-line text-sm leading-relaxed text-heading">{n.body}</p>
              {n.attachments.length > 0 && (
                <ul className="mt-5 space-y-2">
                  {n.attachments.map((a) => (
                    <li key={a.id}>
                      <a href={a.url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 rounded-lg border border-border bg-surface px-3 py-2 text-sm hover:bg-surface-muted">
                        <FileText className="size-4 text-primary" />
                        <span className="min-w-0 flex-1 truncate font-medium text-heading">{a.name}</span>
                        <span className="text-xs text-muted-foreground">{a.size}</span>
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </article>
          </CardContent>
        </Card>
        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Details</CardTitle></CardHeader>
            <CardContent>
              <DetailList
                columns={1}
                items={[
                  { label: 'Audience', value: n.audience },
                  { label: 'Published', value: formatDateTime(n.publishedAt) },
                  { label: 'Created', value: formatDateTime(n.createdAt) },
                  { label: 'Last updated', value: formatDateTime(n.updatedAt) },
                ]}
              />
            </CardContent>
          </Card>
          {canAttach && (
          <Card>
            <CardHeader><CardTitle>Add attachments</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <AttachmentPicker files={files} onChange={setFiles} disabled={attach.isPending} />
              {files.length > 0 && (
                <Button size="sm" className="w-full" loading={attach.isPending} onClick={uploadFiles}>Upload {files.length} file{files.length > 1 ? 's' : ''}</Button>
              )}
            </CardContent>
          </Card>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={dialog === 'publish'}
        onOpenChange={(o) => setDialog(o ? 'publish' : null)}
        title="Publish this notice?"
        description={`It appears in the mobile app for: ${n.audience}. Recipients get a notification.`}
        confirmLabel="Publish"
        loading={publish.isPending}
        onConfirm={() => publish.mutate(n.id, { onSuccess: () => { toast.success('Notice published'); setDialog(null) }, onError: (e) => toast.error(errorMessage(e)) })}
      />
      <ConfirmDialog
        open={dialog === 'delete'}
        onOpenChange={(o) => setDialog(o ? 'delete' : null)}
        title="Delete this notice?"
        description={draft ? 'The draft is removed.' : 'Residents will no longer see it in the app.'}
        confirmLabel="Delete notice"
        destructive
        loading={remove.isPending}
        onConfirm={() =>
          remove.mutate(n.id, {
            onSuccess: () => { toast.success('Notice deleted'); navigate('/society/notices', { replace: true }) },
            onError: (e) => toast.error(errorMessage(e)),
          })
        }
      />
    </>
  )
}
