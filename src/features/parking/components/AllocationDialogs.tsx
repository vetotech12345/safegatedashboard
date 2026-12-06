import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'
import { InlineAlert } from '@/components/feedback/States'
import { FormField } from '@/components/forms/FormField'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/dialog'
import { Input, Label, Select, Textarea } from '@/components/ui/input'
import { Checkbox } from '@/components/ui/switch'
import { FlatPicker } from '@/features/flats/components/FlatPicker'
import { useResetOnOpen } from '@/hooks/useResetOnOpen'
import { optionsFrom } from '@/types/labels'
import { formatDateTime } from '@/utils/format'
import { useAllSlots, useCreateAllocation, useIssuePermit, useParkingSettings, useTransferAllocation, useUpdateAllocation } from '../hooks'
import { ALLOCATION_TYPE_LABELS, PARKING_USAGE_LABELS, PERMIT_TYPE_LABELS, VEHICLE_TYPE_LABELS } from '../labels'
import { defaultAllocationType, usagesForAllocation } from '../rules'
import { allocationSchema, lines, orNull, permitSchema, toIsoOrNull, type AllocationForm, type PermitForm } from '../schemas'
import { isoToLocalDateTime } from '../time'
import type { Allocation, AllocationType, ParkingSlot, PermitType, Vehicle, VehicleType } from '../types'
import { applyErrorsInline } from './formErrors'
import { Plate, SlotText } from './ParkingBits'
import { SlotSelect, VehiclePicker } from './Pickers'

const TYPE_HINTS: Record<AllocationType, string> = {
  PERMANENT: 'A resident slot with no end date (resident or common slots).',
  TEMPORARY: 'A resident slot for a limited period (needs an end date).',
  VISITOR: 'A visitor or common slot for a visit window.',
  PAID: 'A paid / common / resident slot for a paid arrangement.',
  SOCIETY: 'Society, staff, service, emergency or reserved slots for society vehicles.',
}

// ================================================================ new allocation

export function NewAllocationDialog({
  open,
  onOpenChange,
  defaultSlot,
  defaultVehicle,
  defaultType,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  defaultSlot?: ParkingSlot
  defaultVehicle?: Vehicle
  defaultType?: AllocationType
}) {
  const mutation = useCreateAllocation()
  const slots = useAllSlots({}, { enabled: open, fresh: true })
  const resetKeys = [defaultSlot, defaultVehicle, defaultType]
  const [vehicle, setVehicle] = useResetOnOpen<Vehicle | null>(open, defaultVehicle ?? null, resetKeys)
  const [alert, setAlert] = useResetOnOpen<string | null>(open, null, resetKeys)
  const form = useForm<AllocationForm>({
    resolver: zodResolver(allocationSchema),
    defaultValues: { allocationType: 'PERMANENT', slotId: '', flatId: '', vehicleId: '', validFrom: '', validUntil: '', notes: '', issuePermit: true },
  })
  useEffect(() => {
    if (!open) return
    const type = defaultType ?? (defaultSlot ? defaultAllocationType(defaultSlot.usage) : defaultVehicle && defaultVehicle.category !== 'RESIDENT' ? 'SOCIETY' : 'PERMANENT')
    form.reset({ allocationType: type, slotId: defaultSlot?.id ?? '', flatId: defaultVehicle?.flat?.id ?? '', vehicleId: defaultVehicle?.id ?? '', validFrom: '', validUntil: '', notes: '', issuePermit: true })
  }, [open, defaultSlot, defaultVehicle, defaultType, form])
  const type = useWatch({ control: form.control, name: 'allocationType' }) as AllocationType | undefined
  const slotId = useWatch({ control: form.control, name: 'slotId' })
  const errors = form.formState.errors
  const usages = type ? usagesForAllocation(type, vehicle?.category) : undefined
  const chosen = slots.data?.slots.find((s) => s.id === slotId) ?? (defaultSlot?.id === slotId ? defaultSlot : undefined)
  const needsFlat = type === 'PERMANENT' || type === 'TEMPORARY'

  const submit = form.handleSubmit((v) =>
    mutation.mutate(
      {
        slotId: v.slotId,
        allocationType: v.allocationType,
        flatId: v.flatId || null,
        vehicleId: vehicle?.id ?? null,
        validFrom: toIsoOrNull(v.validFrom),
        validUntil: toIsoOrNull(v.validUntil),
        notes: orNull(v.notes),
        ...(vehicle ? { issuePermit: v.issuePermit } : {}),
      },
      {
        onSuccess: (a) => {
          toast.success(`Slot ${a.slot.number} allocated`, { description: a.permit ? `Permit ${a.permit.permitNumber} issued.` : a.flat ? `To flat ${a.flat.label}.` : undefined })
          onOpenChange(false)
        },
        onError: (e) => {
          const apiError = applyErrorsInline(e, form.setError, ['slotId', 'allocationType', 'flatId', 'vehicleId', 'validFrom', 'validUntil', 'notes'], setAlert)
          // The slot list is refetched after every attempt; make the admin pick again from fresh data.
          if (apiError.kind === 'conflict') {
            form.setValue('slotId', '')
            setAlert(`${apiError.message} The list of free slots has been refreshed — choose another slot.`)
          }
        },
      },
    ),
  )

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="New slot allocation" description="The server checks the slot, the vehicle and overlapping periods; a vehicle gets a parking permit with it." size="lg">
        <form onSubmit={submit} noValidate className="space-y-4">
          {alert && <InlineAlert tone="danger" title="The server refused the allocation">{alert}</InlineAlert>}
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Allocation type" error={errors.allocationType?.message} required hint={type ? TYPE_HINTS[type] : undefined}>
              <Select {...form.register('allocationType')} options={optionsFrom(ALLOCATION_TYPE_LABELS)} />
            </FormField>
            <FormField label="Vehicle" error={errors.vehicleId?.message} optional hint="Approved vehicles only. Its flat is used automatically.">
              {(control) => (
                <VehiclePicker
                  {...control}
                  value={vehicle}
                  onChange={(v) => {
                    setVehicle(v)
                    form.setValue('vehicleId', v?.id ?? '')
                    if (v?.flat) form.setValue('flatId', v.flat.id, { shouldValidate: form.formState.isSubmitted })
                  }}
                />
              )}
            </FormField>
            <FormField label="Flat" error={errors.flatId?.message} required={needsFlat} optional={!needsFlat} hint={vehicle?.flat ? 'From the vehicle registration.' : undefined}>
              {(control) => (
                <Controller
                  control={form.control}
                  name="flatId"
                  render={({ field }) => <FlatPicker {...control} value={field.value || undefined} onChange={(id) => field.onChange(id)} disabled={!!vehicle?.flat} />}
                />
              )}
            </FormField>
            <FormField
              label="Slot"
              error={errors.slotId?.message}
              required
              hint={usages ? `Free now and suitable: ${usages.map((u) => PARKING_USAGE_LABELS[u]).join(', ')}${vehicle ? ` · ${VEHICLE_TYPE_LABELS[vehicle.vehicleType]}` : ''}.` : undefined}
            >
              {(control) => (
                <Controller
                  control={form.control}
                  name="slotId"
                  render={({ field }) => (
                    <SlotSelect {...control} slots={slots.data?.slots} loading={slots.isFetching && !slots.data} value={field.value} onChange={field.onChange} usages={usages} vehicleType={vehicle?.vehicleType} includeId={defaultSlot?.id} />
                  )}
                />
              )}
            </FormField>
            <FormField label="Valid from" error={errors.validFrom?.message} optional hint="Empty = now">
              <Input type="datetime-local" {...form.register('validFrom')} />
            </FormField>
            <FormField label="Valid until" error={errors.validUntil?.message} required={type === 'TEMPORARY'} optional={type !== 'TEMPORARY'} hint={type === 'TEMPORARY' ? undefined : 'Empty = no end date'}>
              <Input type="datetime-local" {...form.register('validUntil')} />
            </FormField>
          </div>
          {chosen && chosen.status !== 'AVAILABLE' && (
            <InlineAlert tone="warning">Slot {chosen.number} is not free right now ({chosen.occupied ? 'a vehicle is parked there' : chosen.allocated ? 'already allocated' : 'blocked or reserved'}). The server will refuse an overlapping allocation.</InlineAlert>
          )}
          <FormField label="Notes" error={errors.notes?.message} optional>
            <Textarea {...form.register('notes')} rows={2} maxLength={300} />
          </FormField>
          {vehicle && (
            <div className="flex items-center gap-2">
              <Controller control={form.control} name="issuePermit" render={({ field }) => <Checkbox id="issue-permit" checked={field.value} onCheckedChange={(c) => field.onChange(c === true)} />} />
              <Label htmlFor="issue-permit" className="font-normal">Issue a parking permit for <Plate number={vehicle.registrationNumber} /></Label>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => onOpenChange(false)} disabled={mutation.isPending}>Cancel</Button>
            <Button type="submit" loading={mutation.isPending}>Allocate slot</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

// ================================================================ edit / extend

export function EditAllocationDialog({ allocation, onOpenChange }: { allocation: Allocation | null; onOpenChange: (open: boolean) => void }) {
  const mutation = useUpdateAllocation()
  const [validUntil, setValidUntil] = useState('')
  const [notes, setNotes] = useState('')
  const [vehicle, setVehicle] = useState<Vehicle | null>(null)
  const [alert, setAlert] = useState<string | null>(null)
  const [lastId, setLastId] = useState<string | null>(null)
  if (allocation && allocation.id !== lastId) {
    setLastId(allocation.id)
    setValidUntil(isoToLocalDateTime(allocation.validUntil))
    setNotes(allocation.notes ?? '')
    setVehicle(null)
    setAlert(null)
  }
  if (!allocation && lastId) setLastId(null)
  const invalidEnd = !!validUntil && !!allocation && Date.parse(validUntil) <= Date.parse(allocation.validFrom)

  const save = () => {
    if (!allocation || invalidEnd) return
    const body: { validUntil?: string; vehicleId?: string; notes?: string | null } = {}
    if (validUntil && validUntil !== isoToLocalDateTime(allocation.validUntil)) body.validUntil = new Date(validUntil).toISOString()
    if (vehicle && vehicle.id !== allocation.vehicle?.id) body.vehicleId = vehicle.id
    if (notes.trim() !== (allocation.notes ?? '')) body.notes = notes.trim() || null
    if (!Object.keys(body).length) return onOpenChange(false)
    mutation.mutate(
      { id: allocation.id, body },
      { onSuccess: (a) => { toast.success(`Allocation of ${a.slot.number} updated`); onOpenChange(false) }, onError: (e) => applyErrorsInline(e, () => undefined, [], setAlert) },
    )
  }

  return (
    <Dialog open={!!allocation} onOpenChange={onOpenChange}>
      {allocation && (
        <DialogContent title={`Edit allocation · ${allocation.slot.number}`} description={`${ALLOCATION_TYPE_LABELS[allocation.allocationType]} allocation${allocation.flat ? ` of ${allocation.flat.label}` : ''}, valid from ${formatDateTime(allocation.validFrom)}.`} size="md">
          <form onSubmit={(e) => { e.preventDefault(); save() }} className="space-y-4">
            {alert && <InlineAlert tone="danger">{alert}</InlineAlert>}
            <FormField label="Valid until" error={invalidEnd ? 'The end must be after the start' : undefined} hint={allocation.validUntil ? 'Extend or shorten the allocation.' : 'Currently open-ended. Set a date to end it on schedule.'}>
              <Input type="datetime-local" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} />
            </FormField>
            <FormField label="Change vehicle" optional hint={allocation.vehicle ? `Now: ${allocation.vehicle.registrationNumber}. The old permit is revoked and a new one issued.` : 'Link an approved vehicle of the same flat.'}>
              {(control) => <VehiclePicker {...control} value={vehicle} onChange={setVehicle} flatId={allocation.flat?.id} placeholder="Keep the current vehicle" />}
            </FormField>
            <FormField label="Notes" optional>
              <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} maxLength={300} />
            </FormField>
            <DialogFooter>
              <Button variant="outline" onClick={() => onOpenChange(false)} disabled={mutation.isPending}>Cancel</Button>
              <Button type="submit" loading={mutation.isPending} disabled={invalidEnd}>Save</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      )}
    </Dialog>
  )
}

// ================================================================ reassign (transfer)

export function TransferAllocationDialog({ allocation, onOpenChange }: { allocation: Allocation | null; onOpenChange: (open: boolean) => void }) {
  const mutation = useTransferAllocation()
  const slots = useAllSlots({}, { enabled: !!allocation, fresh: true })
  const [slotId, setSlotId] = useState('')
  const [reason, setReason] = useState('')
  const [alert, setAlert] = useState<string | null>(null)
  const [lastId, setLastId] = useState<string | null>(null)
  if (allocation && allocation.id !== lastId) {
    setLastId(allocation.id)
    setSlotId('')
    setReason('')
    setAlert(null)
  }
  if (!allocation && lastId) setLastId(null)

  const submit = () => {
    if (!allocation || !slotId) return
    mutation.mutate(
      { id: allocation.id, body: { slotId, reason: reason.trim() || null } },
      {
        onSuccess: (a) => { toast.success(`Moved to slot ${a.slot.number}`); onOpenChange(false) },
        onError: (e) => {
          const apiError = applyErrorsInline(e, () => undefined, [], setAlert)
          if (apiError.kind === 'conflict') setSlotId('')
        },
      },
    )
  }

  return (
    <Dialog open={!!allocation} onOpenChange={onOpenChange}>
      {allocation && (
        <DialogContent title="Reassign to another slot" description={<>Currently <SlotText slot={allocation.slot} />. The current allocation ends and a new one starts in the chosen slot, in one step.</>} size="md">
          <form onSubmit={(e) => { e.preventDefault(); submit() }} className="space-y-4">
            {alert && <InlineAlert tone="danger" title="The server refused the transfer">{alert}</InlineAlert>}
            <FormField label="New slot" required hint="Free right now and suitable for this allocation type.">
              {(control) => (
                <SlotSelect
                  {...control}
                  slots={slots.data?.slots}
                  loading={slots.isFetching && !slots.data}
                  value={slotId}
                  onChange={setSlotId}
                  usages={usagesForAllocation(allocation.allocationType)}
                  vehicleType={allocation.vehicle?.vehicleType as VehicleType | undefined}
                  excludeId={allocation.slot.id}
                />
              )}
            </FormField>
            <FormField label="Reason" optional>
              <Input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} placeholder="e.g. Slot under repair" />
            </FormField>
            <DialogFooter>
              <Button variant="outline" onClick={() => onOpenChange(false)} disabled={mutation.isPending}>Cancel</Button>
              <Button type="submit" loading={mutation.isPending} disabled={!slotId}>Move allocation</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      )}
    </Dialog>
  )
}

// ================================================================ permits

const PERMIT_TYPES = (['RESIDENT', 'TEMPORARY', 'VISITOR', 'SOCIETY', 'STAFF', 'SERVICE', 'EMERGENCY'] as const).map((t) => ({ value: t, label: PERMIT_TYPE_LABELS[t] }))

export function IssuePermitDialog({ open, onOpenChange, defaultVehicle, defaultType }: { open: boolean; onOpenChange: (open: boolean) => void; defaultVehicle?: Vehicle; defaultType?: PermitType }) {
  const mutation = useIssuePermit()
  const settings = useParkingSettings()
  const [vehicle, setVehicle] = useResetOnOpen<Vehicle | null>(open, defaultVehicle ?? null, [defaultVehicle, defaultType])
  const [alert, setAlert] = useResetOnOpen<string | null>(open, null, [defaultVehicle, defaultType])
  const form = useForm<PermitForm>({
    resolver: zodResolver(permitSchema),
    defaultValues: { type: 'TEMPORARY', source: 'NUMBER', vehicleId: '', vehicleNumber: '', vehicleType: '', flatId: '', holderName: '', validFrom: '', validUntil: '', conditions: '' },
  })
  useEffect(() => {
    if (!open) return
    const type = (defaultType && defaultType !== 'PAID_MONTHLY' ? defaultType : defaultVehicle && defaultVehicle.category !== 'RESIDENT' && defaultVehicle.category !== 'VISITOR' && defaultVehicle.category !== 'PAID' ? defaultVehicle.category : 'TEMPORARY') as PermitForm['type']
    form.reset({ type, source: defaultVehicle ? 'REGISTERED' : 'NUMBER', vehicleId: defaultVehicle?.id ?? '', vehicleNumber: '', vehicleType: '', flatId: defaultVehicle?.flat?.id ?? '', holderName: '', validFrom: '', validUntil: '', conditions: '' })
  }, [open, defaultVehicle, defaultType, form])
  const source = useWatch({ control: form.control, name: 'source' })
  const type = useWatch({ control: form.control, name: 'type' })
  const errors = form.formState.errors
  const maxDays = settings.data?.maxTemporaryPermitDays

  const submit = form.handleSubmit((v) =>
    mutation.mutate(
      {
        type: v.type,
        ...(v.source === 'REGISTERED' ? { vehicleId: v.vehicleId } : { vehicleNumber: v.vehicleNumber, vehicleType: (v.vehicleType || null) as VehicleType | null }),
        flatId: v.flatId || null,
        holderName: orNull(v.holderName),
        validFrom: toIsoOrNull(v.validFrom),
        validUntil: toIsoOrNull(v.validUntil),
        conditions: lines(v.conditions),
      },
      {
        onSuccess: (p) => { toast.success(`Permit ${p.permitNumber} issued`, { description: `For ${p.vehicleNumber}` }); onOpenChange(false) },
        onError: (e) => applyErrorsInline(e, form.setError, ['type', 'vehicleId', 'vehicleNumber', 'vehicleType', 'flatId', 'holderName', 'validFrom', 'validUntil', 'conditions'], setAlert),
      },
    ),
  )

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Issue parking permit" description="A permit lets a vehicle in at the gate after the guard verifies it. To give the vehicle a slot as well, use New allocation (it issues the permit too). Paid monthly permits come from resident requests." size="lg">
        <form onSubmit={submit} noValidate className="space-y-4">
          {alert && <InlineAlert tone="danger">{alert}</InlineAlert>}
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Permit type" error={errors.type?.message} required>
              <Select {...form.register('type')} options={PERMIT_TYPES} />
            </FormField>
            <FormField label="Vehicle" required>
              <Select {...form.register('source')} options={[{ value: 'REGISTERED', label: 'Registered vehicle' }, { value: 'NUMBER', label: 'Unregistered (enter number)' }]} />
            </FormField>
            {source === 'REGISTERED' ? (
              <FormField label="Registered vehicle" error={errors.vehicleId?.message} required className="sm:col-span-2">
                {(control) => (
                  <VehiclePicker
                    {...control}
                    value={vehicle}
                    onChange={(v) => {
                      setVehicle(v)
                      form.setValue('vehicleId', v?.id ?? '', { shouldValidate: form.formState.isSubmitted })
                      if (v?.flat) form.setValue('flatId', v.flat.id)
                    }}
                  />
                )}
              </FormField>
            ) : (
              <>
                <FormField label="Vehicle number" error={errors.vehicleNumber?.message} required>
                  <Input {...form.register('vehicleNumber')} className="uppercase" placeholder="MH 12 AB 1234" />
                </FormField>
                <FormField label="Vehicle type" error={errors.vehicleType?.message} required>
                  <Select {...form.register('vehicleType')} options={optionsFrom(VEHICLE_TYPE_LABELS)} placeholder="Choose" />
                </FormField>
              </>
            )}
            <FormField label="Flat" error={errors.flatId?.message} optional>
              {(control) => (
                <Controller control={form.control} name="flatId" render={({ field }) => <FlatPicker {...control} value={field.value || undefined} onChange={(id) => field.onChange(id)} disabled={!!vehicle?.flat && source === 'REGISTERED'} />} />
              )}
            </FormField>
            <FormField label="Holder name" error={errors.holderName?.message} optional>
              <Input {...form.register('holderName')} maxLength={80} placeholder="Shown to the guard" />
            </FormField>
            <FormField label="Valid from" error={errors.validFrom?.message} optional hint="Empty = now">
              <Input type="datetime-local" {...form.register('validFrom')} />
            </FormField>
            <FormField label="Valid until" error={errors.validUntil?.message} required={type === 'TEMPORARY' || type === 'VISITOR'} optional={type !== 'TEMPORARY' && type !== 'VISITOR'} hint={type === 'TEMPORARY' && maxDays ? `At most ${maxDays} days (society setting).` : undefined}>
              <Input type="datetime-local" {...form.register('validUntil')} />
            </FormField>
          </div>
          <FormField label="Conditions" error={errors.conditions?.message} optional hint="One per line, up to 10 (e.g. Park in Open parking only).">
            <Textarea {...form.register('conditions')} rows={2} />
          </FormField>
          <DialogFooter>
            <Button variant="outline" onClick={() => onOpenChange(false)} disabled={mutation.isPending}>Cancel</Button>
            <Button type="submit" loading={mutation.isPending}>Issue permit</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
