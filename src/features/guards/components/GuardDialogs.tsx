import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect } from 'react'
import { Controller, useForm, useWatch, type Control, type FieldValues, type Path, type UseFormSetValue } from 'react-hook-form'
import { toast } from 'sonner'
import { FormField } from '@/components/forms/FormField'
import { applyServerErrors } from '@/components/forms/serverErrors'
import { InlineAlert } from '@/components/feedback/States'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/dialog'
import { Input, Label, Select } from '@/components/ui/input'
import { Checkbox } from '@/components/ui/switch'
import { useAccess } from '@/hooks/useAccess'
import { GATE_TYPE_LABELS, GUARD_PERMISSION_LABELS, optionsFrom } from '@/types/labels'
import { useAssignGate, useCreateGate, useCreateGuard, useGates, useUpdateGate, useUpdateGuard } from '../hooks'
import { assignSchema, createGuardSchema, gateSchema, SHIFT_PRESETS, updateGuardSchema, type AssignForm, type CreateGuardForm, type GateForm, type UpdateGuardForm } from '../schemas'
import { ALL_GUARD_PERMISSIONS, type Gate, type Guard, type GuardPermission } from '../types'

function PermissionsField<T extends FieldValues>({ control, name }: { control: Control<T>; name: Path<T> }) {
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium text-heading">Gate permissions</legend>
      <Controller
        control={control}
        name={name}
        render={({ field }) => {
          const value = (field.value ?? []) as GuardPermission[]
          return (
            <div className="flex flex-wrap gap-x-5 gap-y-2">
              {ALL_GUARD_PERMISSIONS.map((p) => (
                <div key={p} className="flex items-center gap-2">
                  <Checkbox
                    id={`perm-${p}`}
                    checked={value.includes(p)}
                    onCheckedChange={(c) => field.onChange(c === true ? [...value, p] : value.filter((x) => x !== p))}
                  />
                  <Label htmlFor={`perm-${p}`} className="font-normal">{GUARD_PERMISSION_LABELS[p]}</Label>
                </div>
              ))}
            </div>
          )
        }}
      />
    </fieldset>
  )
}

function ShiftPresets<T extends FieldValues>({ setValue }: { setValue: UseFormSetValue<T> }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {SHIFT_PRESETS.map((p) => (
        <Button
          key={p.label}
          size="sm"
          variant="outline"
          onClick={() => {
            setValue('shiftName' as Path<T>, p.label as never, { shouldValidate: true })
            setValue('shiftStart' as Path<T>, p.start as never, { shouldValidate: true })
            setValue('shiftEnd' as Path<T>, p.end as never, { shouldValidate: true })
          }}
        >
          {p.label} {p.start}–{p.end}
        </Button>
      ))}
    </div>
  )
}

const activeGateOptions = (gates: Gate[] | undefined) =>
  (gates ?? []).filter((g) => g.status === 'ACTIVE').map((g) => ({ value: g.id, label: `${g.name} (${GATE_TYPE_LABELS[g.gateType]})` }))

export function CreateGuardDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const mutation = useCreateGuard()
  const gates = useGates()
  // Posting the new guard to a gate is an assignment (GUARD_ASSIGN).
  const canAssign = useAccess().can('GUARD_ASSIGN')
  const form = useForm<CreateGuardForm>({ resolver: zodResolver(createGuardSchema) })
  useEffect(() => {
    if (open) form.reset({ name: '', mobile: '', employeeCode: '', agencyName: '', permissions: [...ALL_GUARD_PERMISSIONS], gateId: '', shiftName: '', shiftStart: '', shiftEnd: '' })
  }, [open, form])
  const errors = form.formState.errors
  const gateId = useWatch({ control: form.control, name: 'gateId' })

  const submit = form.handleSubmit((values) => {
    const v = createGuardSchema.parse(values)
    mutation.mutate(
      {
        name: v.name, mobile: v.mobile, countryCode: '+91', employeeCode: v.employeeCode || null, agencyName: v.agencyName || null,
        permissions: v.permissions, gateId: v.gateId || null, shiftName: v.gateId ? v.shiftName || null : null,
        shiftStart: v.gateId ? v.shiftStart || null : null, shiftEnd: v.gateId ? v.shiftEnd || null : null,
      },
      {
        onSuccess: (g) => {
          toast.success(`${g.name} registered`, { description: g.assignment ? `Assigned to ${g.assignment.gate.name}.` : 'Assign a gate before they sign in to the guard app.' })
          onOpenChange(false)
        },
        onError: (e) => applyServerErrors(e, form.setError, ['name', 'mobile', 'employeeCode', 'agencyName', 'permissions', 'gateId', 'shiftName', 'shiftStart', 'shiftEnd']),
      },
    )
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Add security guard" description="The guard signs in to the MyGateApp mobile app with this mobile number." size="lg">
        <form onSubmit={submit} noValidate className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Full name" error={errors.name?.message} required>
              <Input {...form.register('name')} />
            </FormField>
            <FormField label="Mobile number" error={errors.mobile?.message} required>
              <Input {...form.register('mobile')} type="tel" inputMode="numeric" placeholder="98765 43210" />
            </FormField>
            <FormField label="Employee code" error={errors.employeeCode?.message} optional>
              <Input {...form.register('employeeCode')} placeholder="SG-105" />
            </FormField>
            <FormField label="Security agency" error={errors.agencyName?.message} optional>
              <Input {...form.register('agencyName')} />
            </FormField>
          </div>
          <PermissionsField control={form.control} name="permissions" />
          {canAssign ? (
          <div className="rounded-lg border border-border p-4">
            <p className="mb-3 text-sm font-medium text-heading">Gate and shift</p>
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Gate" error={errors.gateId?.message} optional>
                <Select {...form.register('gateId')} options={activeGateOptions(gates.data)} placeholder="Assign later" />
              </FormField>
              <FormField label="Shift name" error={errors.shiftName?.message} optional>
                <Input {...form.register('shiftName')} disabled={!gateId} placeholder="Day shift" />
              </FormField>
              <FormField label="Shift start" error={errors.shiftStart?.message} optional>
                <Input type="time" {...form.register('shiftStart')} disabled={!gateId} />
              </FormField>
              <FormField label="Shift end" error={errors.shiftEnd?.message} optional>
                <Input type="time" {...form.register('shiftEnd')} disabled={!gateId} />
              </FormField>
            </div>
            {gateId ? (
              <div className="mt-3"><ShiftPresets setValue={form.setValue} /></div>
            ) : (
              <InlineAlert tone="warning" className="mt-3">Without a gate the guard cannot use the guard app yet.</InlineAlert>
            )}
          </div>
          ) : (
            <InlineAlert tone="warning">The guard can use the guard app once someone whose role may assign guards posts them to a gate.</InlineAlert>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" loading={mutation.isPending}>Add guard</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function EditGuardDialog({ guard, open, onOpenChange }: { guard: Guard; open: boolean; onOpenChange: (o: boolean) => void }) {
  const mutation = useUpdateGuard()
  const form = useForm<UpdateGuardForm>({ resolver: zodResolver(updateGuardSchema) })
  useEffect(() => {
    if (open) form.reset({ name: guard.name, employeeCode: guard.employeeCode ?? '', agencyName: guard.agencyName ?? '', permissions: guard.permissions })
  }, [open, guard, form])
  const errors = form.formState.errors
  const submit = form.handleSubmit((v) =>
    mutation.mutate(
      { id: guard.id, body: { name: v.name, employeeCode: v.employeeCode || null, agencyName: v.agencyName || null, permissions: v.permissions } },
      {
        onSuccess: () => { toast.success('Guard updated'); onOpenChange(false) },
        onError: (e) => applyServerErrors(e, form.setError, ['name', 'employeeCode', 'agencyName', 'permissions']),
      },
    ),
  )
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={`Edit ${guard.name}`}>
        <form onSubmit={submit} noValidate className="space-y-4">
          <FormField label="Full name" error={errors.name?.message} required>
            <Input {...form.register('name')} />
          </FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Employee code" error={errors.employeeCode?.message} optional>
              <Input {...form.register('employeeCode')} />
            </FormField>
            <FormField label="Security agency" error={errors.agencyName?.message} optional>
              <Input {...form.register('agencyName')} />
            </FormField>
          </div>
          <PermissionsField control={form.control} name="permissions" />
          <DialogFooter>
            <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" loading={mutation.isPending}>Save</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function AssignGateDialog({ guard, open, onOpenChange }: { guard: Guard; open: boolean; onOpenChange: (o: boolean) => void }) {
  const mutation = useAssignGate()
  const gates = useGates()
  const form = useForm<AssignForm>({ resolver: zodResolver(assignSchema) })
  useEffect(() => {
    if (open) {
      const a = guard.assignment
      form.reset({ gateId: a?.gate.id ?? '', shiftName: a?.shiftName ?? '', shiftStart: a?.shiftStart?.slice(0, 5) ?? '', shiftEnd: a?.shiftEnd?.slice(0, 5) ?? '' })
    }
  }, [open, guard, form])
  const errors = form.formState.errors
  const submit = form.handleSubmit((v) =>
    mutation.mutate(
      { id: guard.id, body: { gateId: v.gateId, shiftName: v.shiftName || null, shiftStart: v.shiftStart || null, shiftEnd: v.shiftEnd || null } },
      {
        onSuccess: (g) => { toast.success(`${g.name} assigned to ${g.assignment?.gate.name ?? 'the gate'}`); onOpenChange(false) },
        onError: (e) => applyServerErrors(e, form.setError, ['gateId', 'shiftName', 'shiftStart', 'shiftEnd']),
      },
    ),
  )
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={guard.assignment ? 'Reassign gate and shift' : 'Assign gate and shift'} description={`${guard.name}. The new assignment replaces the current one; the old one stays in the history.`}>
        <form onSubmit={submit} noValidate className="space-y-4">
          <FormField label="Gate" error={errors.gateId?.message} required>
            <Select {...form.register('gateId')} options={activeGateOptions(gates.data)} placeholder="Select a gate" />
          </FormField>
          <FormField label="Shift name" error={errors.shiftName?.message} optional>
            <Input {...form.register('shiftName')} placeholder="Day shift" />
          </FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Shift start" error={errors.shiftStart?.message} optional>
              <Input type="time" {...form.register('shiftStart')} />
            </FormField>
            <FormField label="Shift end" error={errors.shiftEnd?.message} optional hint="Overnight shifts may end before they start">
              <Input type="time" {...form.register('shiftEnd')} />
            </FormField>
          </div>
          <ShiftPresets setValue={form.setValue} />
          <DialogFooter>
            <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" loading={mutation.isPending}>Save assignment</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function GateFormDialog({ gate, open, onOpenChange }: { gate: Gate | null; open: boolean; onOpenChange: (o: boolean) => void }) {
  const create = useCreateGate()
  const update = useUpdateGate()
  const form = useForm<GateForm>({ resolver: zodResolver(gateSchema) })
  useEffect(() => {
    if (open) form.reset(gate ? { name: gate.name, gateType: gate.gateType } : { name: '', gateType: 'MAIN' })
  }, [open, gate, form])
  const submit = form.handleSubmit((v) => {
    const onError = (e: unknown) => applyServerErrors(e, form.setError, ['name', 'gateType'])
    if (gate) update.mutate({ id: gate.id, body: v }, { onSuccess: () => { toast.success('Gate updated'); onOpenChange(false) }, onError })
    else create.mutate(v, { onSuccess: (g) => { toast.success(`${g.name} added`); onOpenChange(false) }, onError })
  })
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={gate ? `Edit ${gate.name}` : 'Add gate'} size="sm">
        <form onSubmit={submit} noValidate className="space-y-4">
          <FormField label="Gate name" error={form.formState.errors.name?.message} required>
            <Input {...form.register('name')} placeholder="Main Gate" />
          </FormField>
          <FormField label="Type" required>
            <Select {...form.register('gateType')} options={optionsFrom(GATE_TYPE_LABELS)} />
          </FormField>
          <DialogFooter>
            <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" loading={create.isPending || update.isPending}>{gate ? 'Save' : 'Add gate'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
