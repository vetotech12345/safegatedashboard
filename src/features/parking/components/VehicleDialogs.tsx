import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'
import { InlineAlert } from '@/components/feedback/States'
import { FormField } from '@/components/forms/FormField'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/dialog'
import { Input, Select } from '@/components/ui/input'
import { FlatPicker } from '@/features/flats/components/FlatPicker'
import { useAccess } from '@/hooks/useAccess'
import { useResetOnOpen } from '@/hooks/useResetOnOpen'
import { optionsFrom } from '@/types/labels'
import { useCreateVehicle, useParkingSettings, useUpdateVehicle } from '../hooks'
import { NUMBER_FORMAT_LABELS, VEHICLE_CATEGORY_LABELS, VEHICLE_TYPE_LABELS } from '../labels'
import { editVehicleSchema, orNull, vehicleSchema, type EditVehicleForm, type VehicleForm } from '../schemas'
import { VEHICLE_TYPES, type Vehicle, type VehicleCategory } from '../types'
import { applyErrorsInline } from './formErrors'

function useTypeOptions() {
  const settings = useParkingSettings()
  const allowed = settings.data?.allowedVehicleTypes.length ? settings.data.allowedVehicleTypes : VEHICLE_TYPES
  return { options: allowed.map((t) => ({ value: t, label: VEHICLE_TYPE_LABELS[t] })), settings: settings.data }
}

export function RegisterVehicleDialog({
  open,
  onOpenChange,
  defaultCategory = 'RESIDENT',
  categories,
  onCreated,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  defaultCategory?: VehicleCategory
  /** Limit the category choice (e.g. society/common vehicles only). */
  categories?: VehicleCategory[]
  onCreated?: (vehicle: Vehicle) => void
}) {
  const mutation = useCreateVehicle()
  // Registrations by staff who may not approve vehicles wait for an approver (VEHICLE_APPROVE).
  const approvesVehicles = useAccess().can('VEHICLE_APPROVE')
  const { options: typeOptions, settings } = useTypeOptions()
  const [alert, setAlert] = useResetOnOpen<string | null>(open, null, [defaultCategory])
  const form = useForm<VehicleForm>({
    resolver: zodResolver(vehicleSchema),
    defaultValues: { registrationNumber: '', vehicleType: 'CAR', category: 'RESIDENT', flatId: '', ownerName: '', make: '', model: '', color: '', numberFormat: '' },
  })
  useEffect(() => {
    if (!open) return
    form.reset({ registrationNumber: '', vehicleType: 'CAR', category: defaultCategory, flatId: '', ownerName: '', make: '', model: '', color: '', numberFormat: '' })
  }, [open, defaultCategory, form])
  const category = useWatch({ control: form.control, name: 'category' })
  const errors = form.formState.errors
  const categoryOptions = optionsFrom(VEHICLE_CATEGORY_LABELS).filter((o) => !categories || categories.includes(o.value as VehicleCategory))

  const submit = form.handleSubmit((v) =>
    mutation.mutate(
      {
        registrationNumber: v.registrationNumber,
        vehicleType: v.vehicleType,
        category: v.category,
        flatId: v.flatId || null,
        ownerName: orNull(v.ownerName),
        make: orNull(v.make),
        model: orNull(v.model),
        color: orNull(v.color),
        numberFormat: v.numberFormat || null,
      },
      {
        onSuccess: (vehicle) => {
          toast.success(`${vehicle.registrationNumber} registered`, {
            description: vehicle.registration.status === 'APPROVED'
              ? 'Approved by the office. Allocate a slot or issue a permit so the gate lets it in.'
              : 'It waits for approval by someone whose role may approve vehicles.',
          })
          onOpenChange(false)
          onCreated?.(vehicle)
        },
        onError: (e) => applyErrorsInline(e, form.setError, ['registrationNumber', 'vehicleType', 'category', 'flatId', 'ownerName', 'make', 'model', 'color', 'numberFormat'], setAlert),
      },
    ),
  )

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title="Register vehicle"
        description={approvesVehicles ? 'Vehicles registered by the society office are approved immediately.' : 'Your registration waits for approval by someone whose role may approve vehicles.'}
        size="lg"
      >
        <form onSubmit={submit} noValidate className="space-y-4">
          {alert && <InlineAlert tone="danger">{alert}</InlineAlert>}
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Vehicle number" error={errors.registrationNumber?.message} required hint="Spaces and hyphens are ignored; the server stores e.g. MH12AB1234.">
              <Input {...form.register('registrationNumber')} className="uppercase" placeholder="MH 12 AB 1234" autoComplete="off" />
            </FormField>
            <FormField label="Vehicle type" error={errors.vehicleType?.message} required hint={settings?.allowedVehicleTypes.length ? 'Only the types the society allows.' : undefined}>
              <Select {...form.register('vehicleType')} options={typeOptions} />
            </FormField>
            <FormField label="Category" error={errors.category?.message} required>
              <Select {...form.register('category')} options={categoryOptions} />
            </FormField>
            <FormField label="Flat" error={errors.flatId?.message} required={category === 'RESIDENT'} optional={category !== 'RESIDENT'}>
              {(control) => <Controller control={form.control} name="flatId" render={({ field }) => <FlatPicker {...control} value={field.value || undefined} onChange={(id) => field.onChange(id)} />} />}
            </FormField>
            {category !== 'RESIDENT' && (
              <FormField label="Owner / user" error={errors.ownerName?.message} required className="sm:col-span-2" hint="E.g. Society maintenance team, Security supervisor, Waste collection contractor.">
                <Input {...form.register('ownerName')} maxLength={80} />
              </FormField>
            )}
            <FormField label="Make" error={errors.make?.message} optional>
              <Input {...form.register('make')} maxLength={40} placeholder="Hyundai" />
            </FormField>
            <FormField label="Model" error={errors.model?.message} optional>
              <Input {...form.register('model')} maxLength={40} placeholder="Creta" />
            </FormField>
            <FormField label="Colour" error={errors.color?.message} optional>
              <Input {...form.register('color')} maxLength={30} placeholder="White" />
            </FormField>
            <FormField label="Number format" error={errors.numberFormat?.message} hint="Any format: for foreign or temporary plates.">
              <Select {...form.register('numberFormat')} options={optionsFrom(NUMBER_FORMAT_LABELS)} placeholder={`Society default (${settings ? NUMBER_FORMAT_LABELS[settings.vehicleNumberFormat] : '…'})`} />
            </FormField>
          </div>
          <InlineAlert tone="info">Registration alone never opens the gate: the guard verifies every vehicle, and entry needs a valid permit or slot as the society settings require.</InlineAlert>
          <DialogFooter>
            <Button variant="outline" onClick={() => onOpenChange(false)} disabled={mutation.isPending}>Cancel</Button>
            <Button type="submit" loading={mutation.isPending}>Register vehicle</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function EditVehicleDialog({ vehicle, open, onOpenChange }: { vehicle: Vehicle; open: boolean; onOpenChange: (open: boolean) => void }) {
  const mutation = useUpdateVehicle()
  const { options: typeOptions } = useTypeOptions()
  const [alert, setAlert] = useResetOnOpen<string | null>(open, null, [vehicle])
  const form = useForm<EditVehicleForm>({ resolver: zodResolver(editVehicleSchema) })
  useEffect(() => {
    if (!open) return
    form.reset({ registrationNumber: vehicle.registrationNumber, vehicleType: vehicle.vehicleType, ownerName: vehicle.ownerName ?? '', make: vehicle.make ?? '', model: vehicle.model ?? '', color: vehicle.color ?? '' })
  }, [open, vehicle, form])
  const errors = form.formState.errors

  const submit = form.handleSubmit((v) =>
    mutation.mutate(
      { id: vehicle.id, body: { registrationNumber: v.registrationNumber, vehicleType: v.vehicleType, ownerName: orNull(v.ownerName), make: orNull(v.make), model: orNull(v.model), color: orNull(v.color) } },
      {
        onSuccess: (updated) => {
          const reapproval = updated.registration.status === 'PENDING' && vehicle.registration.status !== 'PENDING'
          toast.success(`${updated.registrationNumber} updated`, reapproval ? { description: 'The change needs approval again before the gate lets it in.' } : undefined)
          onOpenChange(false)
        },
        onError: (e) => applyErrorsInline(e, form.setError, ['registrationNumber', 'vehicleType', 'ownerName', 'make', 'model', 'color'], setAlert),
      },
    ),
  )

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={`Edit ${vehicle.registrationNumber}`} size="lg">
        <form onSubmit={submit} noValidate className="space-y-4">
          {alert && <InlineAlert tone="danger">{alert}</InlineAlert>}
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Vehicle number" error={errors.registrationNumber?.message} required>
              <Input {...form.register('registrationNumber')} className="uppercase" />
            </FormField>
            <FormField label="Vehicle type" error={errors.vehicleType?.message} required hint="Must fit the allocated slot.">
              <Select {...form.register('vehicleType')} options={typeOptions} />
            </FormField>
            <FormField label="Owner / user" error={errors.ownerName?.message} optional>
              <Input {...form.register('ownerName')} maxLength={80} />
            </FormField>
            <FormField label="Make" error={errors.make?.message} optional>
              <Input {...form.register('make')} maxLength={40} />
            </FormField>
            <FormField label="Model" error={errors.model?.message} optional>
              <Input {...form.register('model')} maxLength={40} />
            </FormField>
            <FormField label="Colour" error={errors.color?.message} optional>
              <Input {...form.register('color')} maxLength={30} />
            </FormField>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => onOpenChange(false)} disabled={mutation.isPending}>Cancel</Button>
            <Button type="submit" loading={mutation.isPending}>Save changes</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
