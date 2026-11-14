import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'
import { FormField } from '@/components/forms/FormField'
import { applyServerErrors } from '@/components/forms/serverErrors'
import { InlineAlert } from '@/components/feedback/States'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/dialog'
import { Input, Select, Textarea } from '@/components/ui/input'
import { SUBSCRIPTION_PLAN_LABELS, optionsFrom } from '@/types/labels'
import { useAddSocietyAdmin, useUpdateSocietyStatus } from '../hooks'
import { addAdminSchema, societyStatusSchema, type AddAdminForm, type SocietyStatusForm } from '../schemas'
import type { Society } from '../types'

export function SocietyStatusDialog({ society, open, onOpenChange }: { society: Society; open: boolean; onOpenChange: (o: boolean) => void }) {
  const mutation = useUpdateSocietyStatus(society.id)
  const form = useForm<SocietyStatusForm>({
    resolver: zodResolver(societyStatusSchema),
    defaultValues: { status: society.status, subscriptionPlan: society.subscriptionPlan, subscriptionValidUntil: society.subscriptionValidUntil ?? '', reason: '' },
  })
  useEffect(() => {
    if (open) form.reset({ status: society.status, subscriptionPlan: society.subscriptionPlan, subscriptionValidUntil: society.subscriptionValidUntil ?? '', reason: '' })
  }, [open, society, form])
  const status = useWatch({ control: form.control, name: 'status' })
  const deactivating = society.status === 'ACTIVE' && status === 'INACTIVE'

  const submit = form.handleSubmit((v) =>
    mutation.mutate(
      { status: v.status, subscriptionPlan: v.subscriptionPlan, subscriptionValidUntil: v.subscriptionValidUntil || null, reason: v.reason || null },
      {
        onSuccess: () => {
          toast.success('Society status updated')
          onOpenChange(false)
        },
        onError: (e) => applyServerErrors(e, form.setError, ['status', 'subscriptionPlan', 'subscriptionValidUntil', 'reason']),
      },
    ),
  )

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Status and subscription" description={society.name}>
        <form onSubmit={submit} noValidate className="space-y-4">
          <FormField label="Status" required>
            <Select {...form.register('status')} options={[{ value: 'ACTIVE', label: 'Active' }, { value: 'INACTIVE', label: 'Inactive' }]} />
          </FormField>
          {deactivating && (
            <InlineAlert tone="warning" title="Members will lose access">
              Residents, guards and administrators of an inactive society cannot sign in or use the society's data.
            </InlineAlert>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Plan" required>
              <Select {...form.register('subscriptionPlan')} options={optionsFrom(SUBSCRIPTION_PLAN_LABELS)} />
            </FormField>
            <FormField label="Valid until" optional error={form.formState.errors.subscriptionValidUntil?.message}>
              <Input type="date" {...form.register('subscriptionValidUntil')} />
            </FormField>
          </div>
          <FormField label="Reason" optional error={form.formState.errors.reason?.message} hint="Recorded in the audit log">
            <Textarea rows={2} maxLength={200} {...form.register('reason')} />
          </FormField>
          <DialogFooter>
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" variant={deactivating ? 'destructive' : 'default'} loading={mutation.isPending}>
              {deactivating ? 'Deactivate society' : 'Save'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function AddAdminDialog({ societyId, societyName, open, onOpenChange }: { societyId: string; societyName: string; open: boolean; onOpenChange: (o: boolean) => void }) {
  const mutation = useAddSocietyAdmin(societyId)
  const form = useForm<AddAdminForm>({ resolver: zodResolver(addAdminSchema), defaultValues: { name: '', mobile: '', email: '' } })
  useEffect(() => {
    if (open) form.reset({ name: '', mobile: '', email: '' })
  }, [open, form])

  const submit = form.handleSubmit((values) => {
    const v = addAdminSchema.parse(values)
    mutation.mutate(
      { name: v.name, mobile: v.mobile, countryCode: '+91', email: v.email || null },
      {
        onSuccess: (m) => {
          toast.success(`${m.name} is now an administrator of ${societyName}`)
          onOpenChange(false)
        },
        onError: (e) => applyServerErrors(e, form.setError, ['name', 'mobile', 'email']),
      },
    )
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Assign society administrator" description={`They will sign in to this dashboard with their mobile number and manage ${societyName}.`}>
        <form onSubmit={submit} noValidate className="space-y-4">
          <FormField label="Full name" error={form.formState.errors.name?.message} required>
            <Input {...form.register('name')} autoComplete="name" />
          </FormField>
          <FormField label="Mobile number" error={form.formState.errors.mobile?.message} required hint="An account is created if this number is new.">
            <Input {...form.register('mobile')} type="tel" inputMode="numeric" placeholder="98765 43210" />
          </FormField>
          <FormField label="Email" error={form.formState.errors.email?.message} optional>
            <Input {...form.register('email')} type="email" autoComplete="email" />
          </FormField>
          <DialogFooter>
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={mutation.isPending}>
              Assign administrator
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
