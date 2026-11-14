import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { FormField } from '@/components/forms/FormField'
import { applyServerErrors } from '@/components/forms/serverErrors'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/dialog'
import { Input, Select } from '@/components/ui/input'
import { mobileField, personName } from '@/features/auth/schemas'
import { FlatMultiPicker } from '@/features/flats/components/FlatPicker'
import { STAFF_CATEGORY_LABELS, optionsFrom } from '@/types/labels'
import { useCreateStaff, useUpdateStaff } from '../hooks'
import type { Staff } from '../types'

/** domesticstaff/dto/StaffDtos.StaffRequest */
const staffSchema = z.object({
  name: personName,
  mobile: mobileField,
  category: z.enum(['MAID', 'DRIVER', 'COOK', 'CLEANER', 'OTHER']),
  flatIds: z.array(z.string()).max(50, 'At most 50 flats'),
  passNumber: z.string().trim().max(30, 'At most 30 characters'),
  workingSince: z.string(),
})
type StaffForm = z.input<typeof staffSchema>

export function StaffFormDialog({ staff, open, onOpenChange }: { staff: Staff | null; open: boolean; onOpenChange: (o: boolean) => void }) {
  const create = useCreateStaff()
  const update = useUpdateStaff()
  const form = useForm<StaffForm>({ resolver: zodResolver(staffSchema) })
  useEffect(() => {
    if (!open) return
    form.reset(
      staff
        ? { name: staff.name, mobile: staff.mobile, category: staff.category, flatIds: staff.assignedFlats.map((f) => f.id), passNumber: staff.passNumber ?? '', workingSince: staff.workingSince ?? '' }
        : { name: '', mobile: '', category: 'MAID', flatIds: [], passNumber: '', workingSince: '' },
    )
  }, [open, staff, form])
  const errors = form.formState.errors

  const submit = form.handleSubmit((values) => {
    const v = staffSchema.parse(values)
    const body = { name: v.name, mobile: v.mobile, category: v.category, flatIds: v.flatIds, passNumber: v.passNumber || null, workingSince: v.workingSince || null }
    const onError = (e: unknown) => applyServerErrors(e, form.setError, ['name', 'mobile', 'category', 'flatIds', 'passNumber', 'workingSince'])
    if (staff) update.mutate({ id: staff.id, body }, { onSuccess: () => { toast.success(`${v.name} updated`); onOpenChange(false) }, onError })
    else create.mutate(body, { onSuccess: (s) => { toast.success(`${s.name} registered`, { description: 'Guards can now check them in at the gate.' }); onOpenChange(false) }, onError })
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={staff ? `Edit ${staff.name}` : 'Register domestic staff'} description="Guards record daily check-in and check-out in the mobile app.">
        <form onSubmit={submit} noValidate className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Full name" error={errors.name?.message} required>
              <Input {...form.register('name')} />
            </FormField>
            <FormField label="Mobile number" error={errors.mobile?.message} required>
              <Input {...form.register('mobile')} type="tel" inputMode="numeric" />
            </FormField>
            <FormField label="Category" error={errors.category?.message} required>
              <Select {...form.register('category')} options={optionsFrom(STAFF_CATEGORY_LABELS)} />
            </FormField>
            <FormField label="Pass number" error={errors.passNumber?.message} optional hint="Society-issued staff pass">
              <Input {...form.register('passNumber')} placeholder="GR-S-1040" />
            </FormField>
            <FormField label="Working since" error={errors.workingSince?.message} optional>
              <Input type="date" {...form.register('workingSince')} />
            </FormField>
          </div>
          <FormField label="Assigned flats" error={errors.flatIds?.message} optional hint="Residents of these flats are notified when the staff member arrives.">
            {(a11y) => <Controller control={form.control} name="flatIds" render={({ field }) => <FlatMultiPicker {...a11y} value={field.value ?? []} onChange={field.onChange} />} />}
          </FormField>
          <DialogFooter>
            <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" loading={create.isPending || update.isPending}>{staff ? 'Save' : 'Register'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
