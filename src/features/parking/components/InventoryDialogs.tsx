import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useEffectEvent, useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/feedback/ConfirmDialog'
import { InlineAlert } from '@/components/feedback/States'
import { FormField } from '@/components/forms/FormField'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/dialog'
import { Input, Label, Select, Textarea } from '@/components/ui/input'
import { Checkbox } from '@/components/ui/switch'
import { useAccess } from '@/hooks/useAccess'
import { useResetOnOpen } from '@/hooks/useResetOnOpen'
import { errorMessage } from '@/services/apiError'
import { optionsFrom } from '@/types/labels'
import { useBulkCreateSlots, useCreateArea, useCreateSlot, useUpdateArea, useUpdateSlot } from '../hooks'
import { PARKING_USAGE_LABELS, VEHICLE_TYPE_LABELS } from '../labels'
import { areaSchema, bulkSlotsSchema, orNull, previewSlotNumbers, slotSchema, type AreaForm, type BulkSlotsForm, type SlotForm } from '../schemas'
import { VEHICLE_TYPES, type ParkingArea, type ParkingSlot, type ParkingUsage, type VehicleType } from '../types'
import { applyErrorsInline } from './formErrors'
import { NewAllocationDialog } from './AllocationDialogs'
import { SlotDetailsPanel } from './SlotGrid'

const usageOptions = optionsFrom(PARKING_USAGE_LABELS)

// ================================================================ areas

export function AreaFormDialog({ area, open, onOpenChange }: { area?: ParkingArea | null; open: boolean; onOpenChange: (open: boolean) => void }) {
  const create = useCreateArea()
  const update = useUpdateArea()
  const [alert, setAlert] = useResetOnOpen<string | null>(open, null, [area])
  const form = useForm<AreaForm>({ resolver: zodResolver(areaSchema), defaultValues: { code: '', name: '', level: '', description: '', usage: 'RESIDENT', vehicleTypes: ['CAR'] } })
  useEffect(() => {
    if (!open) return
    form.reset(
      area
        ? { code: area.code, name: area.name, level: area.level ?? '', description: area.notes ?? '', usage: area.usage, vehicleTypes: area.vehicleTypes }
        : { code: '', name: '', level: '', description: '', usage: 'RESIDENT', vehicleTypes: ['CAR'] },
    )
  }, [open, area, form])
  const errors = form.formState.errors
  const pending = create.isPending || update.isPending
  const fields = ['code', 'name', 'level', 'description', 'usage', 'vehicleTypes']

  const submit = form.handleSubmit((v) => {
    const onError = (e: unknown) => applyErrorsInline(e, form.setError, fields, setAlert)
    if (area) {
      update.mutate(
        { id: area.id, body: { name: v.name, level: orNull(v.level), description: orNull(v.description), usage: v.usage, vehicleTypes: v.vehicleTypes } },
        { onSuccess: (a) => { toast.success(`${a.name} updated`); onOpenChange(false) }, onError },
      )
    } else {
      create.mutate(
        { code: v.code.toUpperCase(), name: v.name, level: orNull(v.level), description: orNull(v.description), usage: v.usage, vehicleTypes: v.vehicleTypes },
        { onSuccess: (a) => { toast.success(`${a.name} created`, { description: 'Add slots to it next.' }); onOpenChange(false) }, onError },
      )
    }
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={area ? `Edit ${area.name}` : 'Add parking area'} description="An area groups slots, e.g. a basement level or the visitor bays." size="lg">
        <form onSubmit={submit} noValidate className="space-y-4">
          {alert && <InlineAlert tone="danger">{alert}</InlineAlert>}
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Area name" error={errors.name?.message} required>
              <Input {...form.register('name')} placeholder="Basement 1" />
            </FormField>
            <FormField label="Code" error={errors.code?.message} required hint={area ? 'The code cannot be changed.' : 'Short and unique, e.g. B1'}>
              <Input {...form.register('code')} disabled={!!area} className="uppercase" placeholder="B1" />
            </FormField>
            <FormField label="Level" error={errors.level?.message} optional>
              <Input {...form.register('level')} placeholder="B1, G, P2…" />
            </FormField>
            <FormField label="Default usage" error={errors.usage?.message} required hint="New slots get this usage unless you choose another.">
              <Select {...form.register('usage')} options={usageOptions} />
            </FormField>
          </div>
          <Controller
            control={form.control}
            name="vehicleTypes"
            render={({ field }) => (
              <fieldset className="space-y-2">
                <legend className="text-sm font-medium text-heading">Allowed vehicle types <span className="text-danger">*</span></legend>
                <div className="flex flex-wrap gap-x-5 gap-y-2">
                  {VEHICLE_TYPES.map((t) => (
                    <div key={t} className="flex items-center gap-2">
                      <Checkbox
                        id={`area-type-${t}`}
                        checked={(field.value ?? []).includes(t)}
                        onCheckedChange={(c) => field.onChange(c === true ? [...(field.value ?? []), t] : (field.value ?? []).filter((x) => x !== t))}
                      />
                      <Label htmlFor={`area-type-${t}`} className="font-normal">{VEHICLE_TYPE_LABELS[t]}</Label>
                    </div>
                  ))}
                </div>
                {errors.vehicleTypes && <p className="text-xs font-medium text-danger" role="alert">{errors.vehicleTypes.message}</p>}
              </fieldset>
            )}
          />
          <FormField label="Description" error={errors.description?.message} optional>
            <Textarea {...form.register('description')} rows={2} maxLength={300} />
          </FormField>
          <DialogFooter>
            <Button variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>Cancel</Button>
            <Button type="submit" loading={pending}>{area ? 'Save changes' : 'Add area'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

// ================================================================ slots

function typeOptions(area: ParkingArea | undefined) {
  return (area?.vehicleTypes ?? VEHICLE_TYPES).map((t) => ({ value: t, label: VEHICLE_TYPE_LABELS[t] }))
}

export function SlotFormDialog({
  slot,
  areas,
  defaultAreaId,
  open,
  onOpenChange,
}: {
  slot?: ParkingSlot | null
  areas: ParkingArea[]
  defaultAreaId?: string
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const create = useCreateSlot()
  const update = useUpdateSlot()
  const [alert, setAlert] = useResetOnOpen<string | null>(open, null, [slot])
  const form = useForm<SlotForm>({ resolver: zodResolver(slotSchema), defaultValues: { areaId: '', number: '', vehicleType: 'CAR', usage: '', notes: '' } })
  const activeAreas = areas.filter((a) => a.status === 'ACTIVE' || a.id === slot?.area.id)
  // Reads the latest area list without re-running when it changes (it is a new array after every refetch).
  const resetForm = useEffectEvent(() => {
    const areaId = slot?.area.id ?? defaultAreaId ?? activeAreas[0]?.id ?? ''
    const area = areas.find((a) => a.id === areaId)
    form.reset(
      slot
        ? { areaId, number: slot.number, vehicleType: slot.vehicleType, usage: slot.usage, notes: slot.notes ?? '' }
        : { areaId, number: '', vehicleType: area?.vehicleTypes[0] ?? 'CAR', usage: '', notes: '' },
    )
  })
  useEffect(() => {
    if (open) resetForm()
  }, [open, slot])
  const areaId = useWatch({ control: form.control, name: 'areaId' })
  const area = areas.find((a) => a.id === areaId)
  const errors = form.formState.errors
  const pending = create.isPending || update.isPending

  const submit = form.handleSubmit((v) => {
    const onError = (e: unknown) => applyErrorsInline(e, form.setError, ['areaId', 'number', 'vehicleType', 'usage', 'notes'], setAlert)
    if (slot) {
      update.mutate(
        { id: slot.id, body: { number: v.number.toUpperCase(), vehicleType: v.vehicleType, usage: (v.usage || slot.usage) as ParkingUsage, notes: orNull(v.notes) } },
        { onSuccess: (s) => { toast.success(`Slot ${s.number} updated`); onOpenChange(false) }, onError },
      )
    } else {
      create.mutate(
        { areaId: v.areaId, number: v.number.toUpperCase(), vehicleType: v.vehicleType, usage: v.usage || null, notes: orNull(v.notes) },
        { onSuccess: (s) => { toast.success(`Slot ${s.number} added to ${s.area.name}`); onOpenChange(false) }, onError },
      )
    }
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={slot ? `Edit slot ${slot.number}` : 'Add parking slot'} size="md">
        <form onSubmit={submit} noValidate className="space-y-4">
          {alert && <InlineAlert tone="danger">{alert}</InlineAlert>}
          <FormField label="Area" error={errors.areaId?.message} required hint={slot ? 'Slots cannot be moved to another area.' : undefined}>
            <Select {...form.register('areaId')} disabled={!!slot} options={activeAreas.map((a) => ({ value: a.id, label: `${a.name} (${a.code})` }))} placeholder="Select an area" />
          </FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Slot number" error={errors.number?.message} required>
              <Input {...form.register('number')} className="uppercase" placeholder="B1-042" />
            </FormField>
            <FormField label="Vehicle type" error={errors.vehicleType?.message} required hint="Two-wheeler slots take bikes and scooters.">
              <Select {...form.register('vehicleType')} options={typeOptions(area)} />
            </FormField>
          </div>
          <FormField label="Usage" error={errors.usage?.message} hint={slot ? 'Society reserved = kept free by the society.' : `Empty = the area's usage (${area ? PARKING_USAGE_LABELS[area.usage] : '—'}).`}>
            <Select {...form.register('usage')} options={usageOptions} placeholder={slot ? undefined : 'Same as the area'} />
          </FormField>
          <FormField label="Notes" error={errors.notes?.message} optional>
            <Input {...form.register('notes')} maxLength={200} />
          </FormField>
          <DialogFooter>
            <Button variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>Cancel</Button>
            <Button type="submit" loading={pending}>{slot ? 'Save changes' : 'Add slot'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function BulkSlotsDialog({ areas, defaultAreaId, open, onOpenChange }: { areas: ParkingArea[]; defaultAreaId?: string; open: boolean; onOpenChange: (open: boolean) => void }) {
  const mutation = useBulkCreateSlots()
  const [alert, setAlert] = useResetOnOpen<string | null>(open, null)
  const form = useForm<BulkSlotsForm>({ resolver: zodResolver(bulkSlotsSchema), defaultValues: { areaId: '', prefix: '', from: 1, to: 20, padding: 3, vehicleType: 'CAR', usage: '' } })
  const activeAreas = areas.filter((a) => a.status === 'ACTIVE')
  // Reset only when the dialog opens; reads the latest area list (a new array after every refetch).
  const resetForm = useEffectEvent(() => {
    const area = areas.find((a) => a.id === defaultAreaId) ?? activeAreas[0]
    form.reset({ areaId: area?.id ?? '', prefix: area ? `${area.code}-` : '', from: 1, to: 20, padding: 3, vehicleType: area?.vehicleTypes[0] ?? 'CAR', usage: '' })
  })
  useEffect(() => {
    if (open) resetForm()
  }, [open])
  const v = useWatch({ control: form.control })
  const area = areas.find((a) => a.id === v.areaId)
  const preview = previewSlotNumbers(v.prefix ?? '', Number(v.from), Number(v.to), Number(v.padding))
  const count = Number(v.to) - Number(v.from) + 1
  const errors = form.formState.errors

  const submit = form.handleSubmit((values) =>
    mutation.mutate(
      { areaId: values.areaId, prefix: values.prefix.toUpperCase(), from: values.from, to: values.to, padding: values.padding, vehicleType: values.vehicleType as VehicleType, usage: values.usage || null },
      {
        onSuccess: (created) => {
          toast.success(`${created.length} slots created`, { description: area?.name })
          onOpenChange(false)
        },
        onError: (e) => applyErrorsInline(e, form.setError, ['areaId', 'prefix', 'from', 'to', 'padding', 'vehicleType', 'usage'], setAlert),
      },
    ),
  )

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Create slots in bulk" description="Creates numbered slots in one area (up to 500 at a time). Existing numbers are refused by the server." size="lg">
        <form onSubmit={submit} noValidate className="space-y-4">
          {alert && <InlineAlert tone="danger">{alert}</InlineAlert>}
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Area" error={errors.areaId?.message} required>
              <Select {...form.register('areaId')} options={activeAreas.map((a) => ({ value: a.id, label: `${a.name} (${a.code})` }))} placeholder="Select an area" />
            </FormField>
            <FormField label="Vehicle type" error={errors.vehicleType?.message} required>
              <Select {...form.register('vehicleType')} options={typeOptions(area)} />
            </FormField>
            <FormField label="Prefix" error={errors.prefix?.message} optional>
              <Input {...form.register('prefix')} className="uppercase" placeholder="B1-" />
            </FormField>
            <FormField label="Digits (padding)" error={errors.padding?.message} required hint="3 → 001, 002…">
              <Input type="number" min={1} max={4} {...form.register('padding', { valueAsNumber: true })} />
            </FormField>
            <FormField label="First number" error={errors.from?.message} required>
              <Input type="number" min={0} max={9999} {...form.register('from', { valueAsNumber: true })} />
            </FormField>
            <FormField label="Last number" error={errors.to?.message} required>
              <Input type="number" min={0} max={9999} {...form.register('to', { valueAsNumber: true })} />
            </FormField>
          </div>
          <FormField label="Usage" error={errors.usage?.message}>
            <Select {...form.register('usage')} options={usageOptions} placeholder={`Same as the area${area ? ` (${PARKING_USAGE_LABELS[area.usage]})` : ''}`} />
          </FormField>
          {preview.length > 0 && (
            <p className="rounded-lg bg-surface-muted px-3 py-2 text-sm">
              <span className="font-medium text-heading">{Number.isFinite(count) ? count : 0} slots:</span> <span className="font-mono">{preview.join(', ')}</span>
            </p>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => onOpenChange(false)} disabled={mutation.isPending}>Cancel</Button>
            <Button type="submit" loading={mutation.isPending}>Create slots</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

// ================================================================ slot actions (panel + dialogs)

/**
 * Details panel of the selected slot with its actions: allocate, edit, reserve / release, out of / back in service.
 * The page passes the slot from its latest list data so the panel follows server updates.
 */
export function SlotActionsLayer({ slot, onClose, areas }: { slot: ParkingSlot | null; onClose: () => void; areas: ParkingArea[] }) {
  const { can } = useAccess()
  const update = useUpdateSlot()
  const [editing, setEditing] = useState<ParkingSlot | null>(null)
  const [service, setService] = useState<ParkingSlot | null>(null)
  const [reserve, setReserve] = useState<ParkingSlot | null>(null)
  const [allocating, setAllocating] = useState<ParkingSlot | null>(null)
  const areaUsage = (s: ParkingSlot) => areas.find((a) => a.id === s.area.id)?.usage ?? 'RESIDENT'
  const releaseUsage = (s: ParkingSlot): ParkingUsage => (areaUsage(s) === 'RESERVED' ? 'COMMON' : areaUsage(s))

  return (
    <>
      <SlotDetailsPanel
        slot={slot}
        onOpenChange={(o) => !o && onClose()}
        canManageInventory={can('PARKING_INVENTORY_MANAGE')}
        canAllocate={can('PARKING_ALLOCATION_MANAGE')}
        onAllocate={(s) => { onClose(); setAllocating(s) }}
        onEdit={(s) => { onClose(); setEditing(s) }}
        onToggleService={(s) => { onClose(); setService(s) }}
        onToggleReserved={(s) => { onClose(); setReserve(s) }}
      />
      <SlotFormDialog slot={editing} areas={areas} open={!!editing} onOpenChange={(o) => !o && setEditing(null)} />
      <NewAllocationDialog open={!!allocating} onOpenChange={(o) => !o && setAllocating(null)} defaultSlot={allocating ?? undefined} />
      <ConfirmDialog
        open={!!service}
        onOpenChange={(o) => !o && setService(null)}
        title={service?.operationalStatus === 'ACTIVE' ? `Take slot ${service?.number} out of service?` : `Return slot ${service?.number} to service?`}
        description={
          service?.operationalStatus === 'ACTIVE'
            ? `It can no longer be allocated or used at the gate.${service.allocated ? ' It is currently allocated — the allocation stays, but the slot is shown as blocked.' : ''}${service.occupied ? ' A vehicle is parked there right now.' : ''}`
            : 'The slot can be allocated and used again.'
        }
        confirmLabel={service?.operationalStatus === 'ACTIVE' ? 'Take out of service' : 'Return to service'}
        destructive={service?.operationalStatus === 'ACTIVE'}
        reasonLabel={service?.operationalStatus === 'ACTIVE' ? 'Reason' : undefined}
        loading={update.isPending}
        onConfirm={(reason) =>
          service &&
          update.mutate(
            { id: service.id, body: service.operationalStatus === 'ACTIVE' ? { operationalStatus: 'OUT_OF_SERVICE', outOfServiceReason: reason || null } : { operationalStatus: 'ACTIVE' } },
            { onSuccess: (s) => { toast.success(`Slot ${s.number} ${s.operationalStatus === 'ACTIVE' ? 'is back in service' : 'is out of service'}`); setService(null) }, onError: (e) => toast.error(errorMessage(e)) },
          )
        }
      />
      <ConfirmDialog
        open={!!reserve}
        onOpenChange={(o) => !o && setReserve(null)}
        title={reserve?.usage === 'RESERVED' ? `Release the reservation of ${reserve?.number}?` : `Reserve slot ${reserve?.number}?`}
        description={
          reserve?.usage === 'RESERVED'
            ? `The slot goes back to ${PARKING_USAGE_LABELS[reserve ? releaseUsage(reserve) : 'RESIDENT'].toLowerCase()} use.`
            : 'A reserved slot is kept for the society (usage "Society reserved"). Resident and visitor allocations can no longer use it.'
        }
        confirmLabel={reserve?.usage === 'RESERVED' ? 'Release' : 'Reserve slot'}
        loading={update.isPending}
        onConfirm={() =>
          reserve &&
          update.mutate(
            { id: reserve.id, body: { usage: reserve.usage === 'RESERVED' ? releaseUsage(reserve) : 'RESERVED' } },
            { onSuccess: (s) => { toast.success(s.usage === 'RESERVED' ? `Slot ${s.number} reserved` : `Slot ${s.number} released`); setReserve(null) }, onError: (e) => toast.error(errorMessage(e)) },
          )
        }
      />
    </>
  )
}
