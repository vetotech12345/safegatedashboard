import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'
import { FormField } from '@/components/forms/FormField'
import { applyServerErrors } from '@/components/forms/serverErrors'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/dialog'
import { Input, Select, Textarea } from '@/components/ui/input'
import { Checkbox, Switch } from '@/components/ui/switch'
import { DAY_LABELS } from '../labels'
import { useCreateAmenity, useUpdateAmenity } from '../hooks'
import { amenitySchema, toAmenityRequest, type AmenityForm } from '../schemas'
import { DAYS, describeSlotLength, SLOT_LENGTHS, slotTimes } from '../slots'
import type { Amenity } from '../types'

const EMPTY: AmenityForm = {
  name: '', description: '', capacity: '1', openDays: [...DAYS], openTime: '06:00', closeTime: '22:00',
  slotMinutes: '60', advanceBookingDays: '30', charge: '', requiresApproval: true,
}

function fromAmenity(a: Amenity): AmenityForm {
  return {
    name: a.name, description: a.description ?? '', capacity: String(a.capacity), openDays: a.openDays, openTime: a.openTime, closeTime: a.closeTime,
    slotMinutes: String(a.slotMinutes), advanceBookingDays: String(a.advanceBookingDays), charge: a.charge?.amount ?? '', requiresApproval: a.requiresApproval,
  }
}

const FIELDS = ['name', 'description', 'capacity', 'openDays', 'openTime', 'closeTime', 'slotMinutes', 'advanceBookingDays', 'charge', 'requiresApproval'] as const

/** Create or edit an amenity, including its time-slot configuration (open days, hours, slot length). */
export function AmenityFormDialog({ amenity, open, onOpenChange, onSaved }: { amenity: Amenity | null; open: boolean; onOpenChange: (o: boolean) => void; onSaved?: (a: Amenity) => void }) {
  const create = useCreateAmenity()
  const update = useUpdateAmenity()
  const form = useForm<AmenityForm>({ resolver: zodResolver(amenitySchema), defaultValues: EMPTY })
  useEffect(() => {
    if (open) form.reset(amenity ? fromAmenity(amenity) : EMPTY)
  }, [open, amenity, form])
  const errors = form.formState.errors
  const [openTime, closeTime, slotMinutes] = useWatch({ control: form.control, name: ['openTime', 'closeTime', 'slotMinutes'] })
  const preview = openTime && closeTime && openTime < closeTime ? slotTimes(openTime, closeTime, Number(slotMinutes)) : []

  const submit = form.handleSubmit((values) => {
    const body = toAmenityRequest(values)
    // Server field names differ for the charge (chargeAmount); map them back onto the form.
    const onError = (e: unknown) => applyServerErrors(e, form.setError, [...FIELDS], { chargeAmount: 'charge' })
    const onSuccess = (a: Amenity) => {
      toast.success(amenity ? `${a.name} saved` : `${a.name} added`)
      onOpenChange(false)
      onSaved?.(a)
    }
    if (amenity) update.mutate({ id: amenity.id, body }, { onSuccess, onError })
    else create.mutate(body, { onSuccess, onError })
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={amenity ? `Edit ${amenity.name}` : 'New amenity'} description="Residents book one slot at a time. Changing the hours does not move existing bookings." size="lg">
        <form onSubmit={submit} noValidate className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Name" error={errors.name?.message} required>
              <Input {...form.register('name')} placeholder="Clubhouse hall" />
            </FormField>
            <FormField label="Capacity per slot" error={errors.capacity?.message} required hint="1 = one booking at a time (exclusive use)">
              <Input {...form.register('capacity')} inputMode="numeric" />
            </FormField>
          </div>
          <FormField label="Description" error={errors.description?.message} optional>
            <Textarea rows={2} {...form.register('description')} />
          </FormField>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-heading">Open days</legend>
            <Controller
              control={form.control}
              name="openDays"
              render={({ field }) => (
                <div className="flex flex-wrap gap-3">
                  {DAYS.map((d) => (
                    <label key={d} className="inline-flex items-center gap-1.5 text-sm">
                      <Checkbox
                        checked={field.value.includes(d)}
                        onCheckedChange={(on) => field.onChange(on ? DAYS.filter((x) => x === d || field.value.includes(x)) : field.value.filter((x) => x !== d))}
                        aria-label={DAY_LABELS[d]}
                      />
                      {DAY_LABELS[d]}
                    </label>
                  ))}
                </div>
              )}
            />
            {errors.openDays && <p className="text-sm text-danger">{errors.openDays.message}</p>}
          </fieldset>
          <div className="grid gap-4 sm:grid-cols-3">
            <FormField label="Opens at" error={errors.openTime?.message} required>
              <Input type="time" {...form.register('openTime')} />
            </FormField>
            <FormField label="Closes at" error={errors.closeTime?.message} required>
              <Input type="time" {...form.register('closeTime')} />
            </FormField>
            <FormField label="Slot length" error={errors.slotMinutes?.message} required>
              <Select {...form.register('slotMinutes')} options={SLOT_LENGTHS.map((m) => ({ value: String(m), label: describeSlotLength(m) }))} />
            </FormField>
          </div>
          <p className="text-xs text-muted-foreground" aria-live="polite">
            {preview.length ? `${preview.length} slots a day: ${preview.map((s) => s.startTime).join(', ')}` : 'No slots fit in these hours.'}
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Bookable up to (days ahead)" error={errors.advanceBookingDays?.message} required>
              <Input {...form.register('advanceBookingDays')} inputMode="numeric" />
            </FormField>
            <FormField label="Charge per slot (₹)" error={errors.charge?.message} optional hint="Leave empty if free. Collected offline.">
              <Input {...form.register('charge')} inputMode="decimal" placeholder="Free" />
            </FormField>
          </div>
          <label className="flex items-center justify-between gap-3 rounded-lg border border-border p-3 text-sm">
            <span>
              <span className="font-medium text-heading">Bookings need approval</span>
              <span className="block text-xs text-muted-foreground">Off: bookings are confirmed at once while the slot has room.</span>
            </span>
            <Controller control={form.control} name="requiresApproval" render={({ field }) => <Switch checked={field.value} onCheckedChange={field.onChange} aria-label="Bookings need approval" />} />
          </label>
          <DialogFooter>
            <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" loading={create.isPending || update.isPending}>{amenity ? 'Save' : 'Add amenity'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
