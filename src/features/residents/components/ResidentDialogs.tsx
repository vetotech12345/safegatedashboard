import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { FormField } from '@/components/forms/FormField'
import { applyServerErrors } from '@/components/forms/serverErrors'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/dialog'
import { Input, Label, Select, Textarea } from '@/components/ui/input'
import { Checkbox } from '@/components/ui/switch'
import { FlatPicker } from '@/features/flats/components/FlatPicker'
import { OCCUPANCY_LABELS, optionsFrom } from '@/types/labels'
import { toLocalDateString } from '@/utils/format'
import { useCreateResident, useEndResidency, useTransferResident, useUpdateResident } from '../hooks'
import {
  editResidentSchema,
  endSchema,
  residentSchema,
  transferSchema,
  type EditResidentForm,
  type EndForm,
  type ResidentForm,
  type TransferForm,
} from '../schemas'
import type { Resident } from '../types'

const occupancyOptions = optionsFrom(OCCUPANCY_LABELS)

export function AddResidentDialog({ open, onOpenChange, defaultFlatId, onCreated }: {
  open: boolean
  onOpenChange: (o: boolean) => void
  defaultFlatId?: string
  onCreated?: (r: Resident) => void
}) {
  const mutation = useCreateResident()
  const form = useForm<ResidentForm>({ resolver: zodResolver(residentSchema) })
  useEffect(() => {
    if (open) form.reset({ name: '', mobile: '', email: '', flatId: defaultFlatId ?? '', occupancy: 'OWNER', primary: false, startDate: toLocalDateString(new Date()) })
  }, [open, defaultFlatId, form])
  const errors = form.formState.errors

  const submit = form.handleSubmit((values) => {
    const v = residentSchema.parse(values)
    mutation.mutate(
      { name: v.name, mobile: v.mobile, countryCode: '+91', email: v.email || null, flatId: v.flatId, occupancy: v.occupancy, primary: v.primary || undefined, startDate: v.startDate || null },
      {
        onSuccess: (r) => {
          toast.success(`${r.name} added to ${r.flat.label}`, { description: 'They can now sign in to the mobile app with this number.' })
          onOpenChange(false)
          onCreated?.(r)
        },
        onError: (e) => applyServerErrors(e, form.setError, ['name', 'mobile', 'email', 'flatId', 'occupancy', 'startDate']),
      },
    )
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Add resident" description="Residents added by an administrator are active immediately.">
        <form onSubmit={submit} noValidate className="space-y-4">
          <FormField label="Full name" error={errors.name?.message} required>
            <Input {...form.register('name')} autoComplete="off" />
          </FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Mobile number" error={errors.mobile?.message} required>
              <Input {...form.register('mobile')} type="tel" inputMode="numeric" placeholder="98765 43210" />
            </FormField>
            <FormField label="Email" error={errors.email?.message} optional>
              <Input {...form.register('email')} type="email" />
            </FormField>
            <FormField label="Flat" error={errors.flatId?.message} required>
              {(a11y) => <Controller control={form.control} name="flatId" render={({ field }) => <FlatPicker {...a11y} value={field.value} onChange={(flatId) => field.onChange(flatId)} />} />}
            </FormField>
            <FormField label="Owner or tenant" error={errors.occupancy?.message} required>
              <Select {...form.register('occupancy')} options={occupancyOptions} />
            </FormField>
            <FormField label="Start date" error={errors.startDate?.message} optional>
              <Input type="date" {...form.register('startDate')} />
            </FormField>
          </div>
          <Controller
            control={form.control}
            name="primary"
            render={({ field }) => (
              <div className="flex items-center gap-2">
                <Checkbox id="resident-primary" checked={field.value} onCheckedChange={(c) => field.onChange(c === true)} />
                <Label htmlFor="resident-primary" className="font-normal">Primary resident of the flat (main contact)</Label>
              </div>
            )}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" loading={mutation.isPending}>Add resident</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function EditResidentDialog({ resident, open, onOpenChange }: { resident: Resident; open: boolean; onOpenChange: (o: boolean) => void }) {
  const mutation = useUpdateResident()
  const form = useForm<EditResidentForm>({ resolver: zodResolver(editResidentSchema) })
  useEffect(() => {
    if (open) form.reset({ name: resident.name, email: resident.email ?? '', occupancy: resident.occupancy, primary: resident.primary })
  }, [open, resident, form])
  const errors = form.formState.errors
  const submit = form.handleSubmit((v) =>
    mutation.mutate(
      { id: resident.id, body: { name: v.name, email: v.email || null, occupancy: v.occupancy, primary: v.primary } },
      {
        onSuccess: () => { toast.success('Resident updated'); onOpenChange(false) },
        onError: (e) => applyServerErrors(e, form.setError, ['name', 'email', 'occupancy', 'primary']),
      },
    ),
  )
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={`Edit ${resident.name}`} description={`Flat ${resident.flat.label}. The mobile number cannot be changed here.`}>
        <form onSubmit={submit} noValidate className="space-y-4">
          <FormField label="Full name" error={errors.name?.message} required>
            <Input {...form.register('name')} />
          </FormField>
          <FormField label="Email" error={errors.email?.message} optional>
            <Input type="email" {...form.register('email')} />
          </FormField>
          <FormField label="Owner or tenant" required>
            <Select {...form.register('occupancy')} options={occupancyOptions} />
          </FormField>
          <Controller
            control={form.control}
            name="primary"
            render={({ field }) => (
              <div className="flex items-center gap-2">
                <Checkbox id="edit-primary" checked={field.value} onCheckedChange={(c) => field.onChange(c === true)} />
                <Label htmlFor="edit-primary" className="font-normal">Primary resident of {resident.flat.label}</Label>
              </div>
            )}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" loading={mutation.isPending}>Save</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function TransferDialog({ resident, open, onOpenChange }: { resident: Resident; open: boolean; onOpenChange: (o: boolean) => void }) {
  const mutation = useTransferResident()
  const form = useForm<TransferForm>({ resolver: zodResolver(transferSchema) })
  useEffect(() => {
    if (open) form.reset({ flatId: '', occupancy: resident.occupancy, startDate: toLocalDateString(new Date()), reason: '' })
  }, [open, resident, form])
  const errors = form.formState.errors
  const submit = form.handleSubmit((v) =>
    mutation.mutate(
      { id: resident.id, body: { flatId: v.flatId, occupancy: v.occupancy, startDate: v.startDate || null, reason: v.reason || null } },
      {
        onSuccess: (r) => { toast.success(`${r.name} moved to ${r.flat.label}`); onOpenChange(false) },
        onError: (e) => applyServerErrors(e, form.setError, ['flatId', 'occupancy', 'startDate', 'reason']),
      },
    ),
  )
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Transfer to another flat" description={`${resident.name} leaves ${resident.flat.label}; the old membership is kept as occupancy history.`}>
        <form onSubmit={submit} noValidate className="space-y-4">
          <FormField label="New flat" error={errors.flatId?.message} required>
            {(a11y) => <Controller control={form.control} name="flatId" render={({ field }) => <FlatPicker {...a11y} value={field.value} onChange={(id) => field.onChange(id)} exclude={[resident.flat.id]} />} />}
          </FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Owner or tenant" required>
              <Select {...form.register('occupancy')} options={occupancyOptions} />
            </FormField>
            <FormField label="Move-in date" optional>
              <Input type="date" {...form.register('startDate')} />
            </FormField>
          </div>
          <FormField label="Reason" error={errors.reason?.message} optional>
            <Textarea rows={2} maxLength={200} {...form.register('reason')} />
          </FormField>
          <DialogFooter>
            <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" loading={mutation.isPending}>Transfer</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function EndResidencyDialog({ resident, open, onOpenChange }: { resident: Resident; open: boolean; onOpenChange: (o: boolean) => void }) {
  const mutation = useEndResidency()
  const form = useForm<EndForm>({ resolver: zodResolver(endSchema) })
  useEffect(() => {
    if (open) form.reset({ endDate: toLocalDateString(new Date()), reason: '' })
  }, [open, form])
  const submit = form.handleSubmit((v) =>
    mutation.mutate(
      { id: resident.id, body: { endDate: v.endDate || null, reason: v.reason || null } },
      {
        onSuccess: () => { toast.success(`${resident.name} moved out of ${resident.flat.label}`); onOpenChange(false) },
        onError: (e) => applyServerErrors(e, form.setError, ['endDate', 'reason']),
      },
    ),
  )
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="End flat membership" description={`${resident.name} will no longer be a resident of ${resident.flat.label}. The record stays in the occupancy history.`} size="sm">
        <form onSubmit={submit} noValidate className="space-y-4">
          <FormField label="Move-out date" optional>
            <Input type="date" {...form.register('endDate')} />
          </FormField>
          <FormField label="Reason" error={form.formState.errors.reason?.message} optional>
            <Textarea rows={2} maxLength={200} placeholder="Lease ended" {...form.register('reason')} />
          </FormField>
          <DialogFooter>
            <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" variant="destructive" loading={mutation.isPending}>End membership</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
