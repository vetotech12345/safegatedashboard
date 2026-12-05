import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'
import { FormField } from '@/components/forms/FormField'
import { applyServerErrors } from '@/components/forms/serverErrors'
import { ErrorState, InlineAlert, PageSkeleton } from '@/components/feedback/States'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardFooter } from '@/components/ui/card'
import { Input, Label, Select, Textarea } from '@/components/ui/input'
import { Checkbox, Switch } from '@/components/ui/switch'
import { useTowers } from '@/features/towers/hooks'
import { useAccess } from '@/hooks/useAccess'
import { errorMessage } from '@/services/apiError'
import { NOTICE_AUDIENCE_LABELS, NOTICE_CATEGORY_LABELS, optionsFrom } from '@/types/labels'
import { AttachmentPicker } from '../components/AttachmentPicker'
import { noticesApi } from '../api'
import { useCreateNotice, useNotice, usePublishNotice, useUpdateNotice } from '../hooks'
import { noticeSchema, type NoticeForm } from '../schemas'

const FIELDS = ['title', 'body', 'category', 'important', 'audience', 'towerIds', 'postedBy'] as const

export function NoticeFormPage() {
  const { id } = useParams()
  const editing = !!id
  const canPublish = useAccess().can('NOTICE_PUBLISH')
  const publishNotice = usePublishNotice()
  const [intent, setIntent] = useState<'draft' | 'publish' | null>(null)
  const navigate = useNavigate()
  const notice = useNotice(id)
  const towers = useTowers()
  const create = useCreateNotice()
  const update = useUpdateNotice()
  const [files, setFiles] = useState<File[]>([])
  const [uploading, setUploading] = useState(false)
  const form = useForm<NoticeForm>({
    resolver: zodResolver(noticeSchema),
    defaultValues: { title: '', body: '', category: 'GENERAL', important: false, audience: 'RESIDENTS', towerIds: [], postedBy: 'Society Office' },
  })
  const errors = form.formState.errors
  const audience = useWatch({ control: form.control, name: 'audience' })
  const bodyText = useWatch({ control: form.control, name: 'body' })

  useEffect(() => {
    if (notice.data) {
      const n = notice.data
      form.reset({ title: n.title, body: n.body, category: n.category, important: n.important, audience: n.audienceType, towerIds: n.towerIds, postedBy: n.postedBy })
    }
  }, [notice.data, form])

  /** Uploads the picked files; false (after telling the user) when one fails. */
  const uploadAll = async (noticeId: string) => {
    if (!files.length) return true
    setUploading(true)
    try {
      for (const f of files) await noticesApi.attach(noticeId, f, f.name)
      return true
    } catch (e) {
      toast.error(`Attachment upload failed: ${errorMessage(e)}`)
      return false
    } finally {
      setUploading(false)
    }
  }

  const save = (publish: boolean) =>
    form.handleSubmit((v) => {
      setIntent(publish ? 'publish' : 'draft')
      const body = { ...v, towerIds: v.audience === 'TOWERS' ? v.towerIds : [], postedBy: v.postedBy || null }
      const onError = (e: unknown) => applyServerErrors(e, form.setError, FIELDS)
      if (editing) {
        update.mutate(
          { id: id!, body },
          {
            onSuccess: async (n) => {
              await uploadAll(n.id)
              toast.success('Notice saved')
              navigate(`/society/notices/${n.id}`)
            },
            onError,
          },
        )
      } else {
        // With attachments the notice is published once they are uploaded: residents get it complete, and staff
        // without NOTICE_EDIT may attach files only to their own draft.
        const publishAfterUpload = publish && files.length > 0
        create.mutate(
          { ...body, publish: publish && !publishAfterUpload },
          {
            onSuccess: async (n) => {
              const uploaded = await uploadAll(n.id)
              let published = n.status === 'PUBLISHED'
              if (publishAfterUpload && uploaded) {
                try {
                  published = (await publishNotice.mutateAsync(n.id)).status === 'PUBLISHED'
                } catch (e) {
                  toast.error(`Saved as a draft; publishing failed: ${errorMessage(e)}`)
                }
              }
              toast.success(published ? 'Notice published' : 'Draft saved', { description: published ? 'Residents see it in the mobile app now.' : undefined })
              navigate(`/society/notices/${n.id}`)
            },
            onError,
          },
        )
      }
    })()

  if (editing && notice.isLoading) return <PageSkeleton />
  if (editing && notice.error) return <ErrorState error={notice.error} onRetry={() => notice.refetch()} />
  const busy = create.isPending || update.isPending || uploading || publishNotice.isPending
  const published = notice.data?.status === 'PUBLISHED'

  return (
    <>
      <PageHeader
        title={editing ? 'Edit notice' : 'New notice'}
        description={editing ? notice.data?.title : 'Write an announcement for the society.'}
        backTo={editing ? `/society/notices/${id}` : '/society/notices'}
      />
      {published && (
        <InlineAlert tone="warning" className="mb-4 max-w-3xl">This notice is already published; changes are visible to residents immediately.</InlineAlert>
      )}
      <form onSubmit={(e) => { e.preventDefault(); save(false) }} noValidate className="max-w-3xl">
        <Card>
          <CardContent className="space-y-4 pt-5">
            <FormField label="Title" error={errors.title?.message} required>
              <Input {...form.register('title')} maxLength={150} placeholder="Water supply interruption on Saturday" />
            </FormField>
            <FormField label="Message" error={errors.body?.message} required hint={`${bodyText?.length ?? 0} / 5000`}>
              <Textarea {...form.register('body')} rows={8} maxLength={5000} />
            </FormField>
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Category" error={errors.category?.message} required>
                <Select {...form.register('category')} options={optionsFrom(NOTICE_CATEGORY_LABELS)} />
              </FormField>
              <FormField label="Posted by" error={errors.postedBy?.message} optional>
                <Input {...form.register('postedBy')} maxLength={80} />
              </FormField>
              <FormField label="Audience" error={errors.audience?.message} required>
                <Select {...form.register('audience')} options={optionsFrom(NOTICE_AUDIENCE_LABELS)} />
              </FormField>
            </div>
            {audience === 'TOWERS' && (
              <fieldset className="space-y-2">
                <legend className="text-sm font-medium text-heading">Towers</legend>
                <Controller
                  control={form.control}
                  name="towerIds"
                  render={({ field }) => (
                    <div className="flex flex-wrap gap-x-5 gap-y-2">
                      {(towers.data ?? []).map((t) => (
                        <div key={t.id} className="flex items-center gap-2">
                          <Checkbox id={`tower-${t.id}`} checked={field.value.includes(t.id)} onCheckedChange={(c) => field.onChange(c === true ? [...field.value, t.id] : field.value.filter((x) => x !== t.id))} />
                          <Label htmlFor={`tower-${t.id}`} className="font-normal">{t.name}</Label>
                        </div>
                      ))}
                    </div>
                  )}
                />
                {errors.towerIds?.message && <p className="text-xs font-medium text-danger" role="alert">{errors.towerIds.message}</p>}
              </fieldset>
            )}
            <Controller
              control={form.control}
              name="important"
              render={({ field }) => (
                <label className="flex items-center gap-3 rounded-lg border border-border p-3">
                  <Switch checked={field.value} onCheckedChange={field.onChange} aria-label="Mark as important" />
                  <span>
                    <span className="block text-sm font-medium text-heading">Important</span>
                    <span className="block text-xs text-muted-foreground">Highlighted in the resident app.</span>
                  </span>
                </label>
              )}
            />
            <div>
              <p className="mb-2 text-sm font-medium text-heading">Attachments</p>
              {notice.data?.attachments.length ? (
                <ul className="mb-2 space-y-1 text-sm text-muted-foreground">
                  {notice.data.attachments.map((a) => <li key={a.id}>{a.name} · {a.size}</li>)}
                </ul>
              ) : null}
              <AttachmentPicker files={files} onChange={setFiles} disabled={busy} />
            </div>
            <p className="text-xs text-muted-foreground">Scheduling a publish date is not supported by the backend yet; notices publish immediately or stay as drafts.</p>
          </CardContent>
          <CardFooter className="flex-wrap justify-end">
            <Button variant="outline" onClick={() => navigate(-1)} disabled={busy}>Cancel</Button>
            {editing ? (
              <Button type="submit" loading={busy}>Save changes</Button>
            ) : (
              <>
                <Button type="submit" variant="outline" loading={busy && intent !== 'publish'}>Save as draft</Button>
                {canPublish && <Button onClick={() => save(true)} loading={busy && intent === 'publish'}>Publish now</Button>}
              </>
            )}
          </CardFooter>
        </Card>
      </form>
    </>
  )
}
