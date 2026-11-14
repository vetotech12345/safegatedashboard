import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'
import { FormField } from '@/components/forms/FormField'
import { applyServerErrors } from '@/components/forms/serverErrors'
import { InlineAlert } from '@/components/feedback/States'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/dialog'
import { Input, Select } from '@/components/ui/input'
import { useBulkCreateFlats } from '@/features/flats/hooks'
import { useCreateTower, useCreateWing, useUpdateTower } from '../hooks'
import { bulkFlatsSchema, previewFlatNumber, towerSchema, wingSchema, type BulkFlatsForm, type TowerForm, type WingForm } from '../schemas'
import type { Tower } from '../types'

export function TowerFormDialog({ tower, open, onOpenChange }: { tower: Tower | null; open: boolean; onOpenChange: (o: boolean) => void }) {
  const create = useCreateTower()
  const update = useUpdateTower()
  const form = useForm<TowerForm>({ resolver: zodResolver(towerSchema), defaultValues: { code: '', name: '', floorCount: '', status: 'ACTIVE' } })
  useEffect(() => {
    if (open) {
      form.reset(
        tower
          ? { code: tower.code, name: tower.name, floorCount: tower.floorCount?.toString() ?? '', status: tower.status }
          : { code: '', name: '', floorCount: '', status: 'ACTIVE' },
      )
    }
  }, [open, tower, form])

  const submit = form.handleSubmit((values) => {
    const v = towerSchema.parse(values)
    const floorCount = v.floorCount === '' ? null : Number(v.floorCount)
    const onError = (e: unknown) => applyServerErrors(e, form.setError, ['code', 'name', 'floorCount', 'status'])
    if (tower) {
      update.mutate(
        { id: tower.id, body: { code: v.code, name: v.name, floorCount, status: v.status } },
        { onSuccess: (t) => { toast.success(`${t.name} updated`); onOpenChange(false) }, onError },
      )
    } else {
      create.mutate(
        { code: v.code, name: v.name, floorCount },
        { onSuccess: (t) => { toast.success(`${t.name} created`, { description: 'Next: add flats with bulk create.' }); onOpenChange(false) }, onError },
      )
    }
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={tower ? `Edit ${tower.name}` : 'Add tower'}>
        <form onSubmit={submit} noValidate className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Tower code" error={form.formState.errors.code?.message} required hint="Short code used in flat labels, e.g. A → A-1204">
              <Input {...form.register('code')} className="uppercase" placeholder="A" />
            </FormField>
            <FormField label="Floors" error={form.formState.errors.floorCount?.message} optional>
              <Input {...form.register('floorCount')} inputMode="numeric" placeholder="14" />
            </FormField>
          </div>
          <FormField label="Tower name" error={form.formState.errors.name?.message} required>
            <Input {...form.register('name')} placeholder="Tower A" />
          </FormField>
          {tower && (
            <FormField label="Status" required>
              <Select {...form.register('status')} options={[{ value: 'ACTIVE', label: 'Active' }, { value: 'INACTIVE', label: 'Inactive' }]} />
            </FormField>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" loading={create.isPending || update.isPending}>{tower ? 'Save' : 'Add tower'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function WingFormDialog({ tower, open, onOpenChange }: { tower: Tower | null; open: boolean; onOpenChange: (o: boolean) => void }) {
  const create = useCreateWing()
  const form = useForm<WingForm>({ resolver: zodResolver(wingSchema), defaultValues: { name: '' } })
  useEffect(() => {
    if (open) form.reset({ name: '' })
  }, [open, form])
  if (!tower) return null
  const submit = form.handleSubmit((v) =>
    create.mutate(
      { towerId: tower.id, name: v.name },
      {
        onSuccess: (w) => { toast.success(`Wing ${w.name} added to ${tower.name}`); onOpenChange(false) },
        onError: (e) => applyServerErrors(e, form.setError, ['name']),
      },
    ),
  )
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={`Add wing to ${tower.name}`} description="Wings are optional. Flats in a wing get labels like A-East-1204." size="sm">
        <form onSubmit={submit} noValidate className="space-y-4">
          <FormField label="Wing name" error={form.formState.errors.name?.message} required>
            <Input {...form.register('name')} placeholder="East" autoFocus />
          </FormField>
          <InlineAlert>Editing or deleting wings is not available from the backend yet.</InlineAlert>
          <DialogFooter>
            <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" loading={create.isPending}>Add wing</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function BulkFlatsDialog({ towers, initialTowerId, open, onOpenChange }: {
  towers: Tower[]
  initialTowerId?: string
  open: boolean
  onOpenChange: (o: boolean) => void
}) {
  const mutation = useBulkCreateFlats()
  const form = useForm<BulkFlatsForm>({
    resolver: zodResolver(bulkFlatsSchema),
    defaultValues: { towerId: '', wingId: '', fromFloor: 1, toFloor: 10, unitsPerFloor: 4, flatType: '' },
  })
  useEffect(() => {
    if (open) {
      const t = towers.find((x) => x.id === initialTowerId) ?? towers[0]
      form.reset({ towerId: t?.id ?? '', wingId: '', fromFloor: 1, toFloor: t?.floorCount || 10, unitsPerFloor: 4, flatType: '' })
    }
  }, [open, initialTowerId, towers, form])

  const v = useWatch({ control: form.control }) as BulkFlatsForm
  const tower = towers.find((t) => t.id === v.towerId)
  const valid = Number.isInteger(v.fromFloor) && Number.isInteger(v.toFloor) && v.toFloor >= v.fromFloor && v.unitsPerFloor >= 1 && v.unitsPerFloor <= 50
  const count = valid ? (v.toFloor - v.fromFloor + 1) * v.unitsPerFloor : 0
  const first = valid ? previewFlatNumber(v.fromFloor, 1) : ''
  const last = valid ? previewFlatNumber(v.toFloor, v.unitsPerFloor) : ''

  const submit = form.handleSubmit((values) =>
    mutation.mutate(
      { towerId: values.towerId, wingId: values.wingId || null, fromFloor: values.fromFloor, toFloor: values.toFloor, unitsPerFloor: values.unitsPerFloor, flatType: values.flatType || null },
      {
        onSuccess: (r) => {
          toast.success(`${r.created} flats created`, {
            description: r.skipped ? `${r.skipped} already existed and were skipped (${r.skippedNumbers.slice(0, 6).join(', ')}${r.skipped > 6 ? '…' : ''}).` : undefined,
          })
          onOpenChange(false)
        },
        onError: (e) => applyServerErrors(e, form.setError, ['towerId', 'wingId', 'fromFloor', 'toFloor', 'unitsPerFloor', 'flatType']),
      },
    ),
  )
  const num = { setValueAs: (x: string) => (x === '' ? Number.NaN : Number(x)) }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Bulk create flats" description="Creates flats floor by floor. Numbers that already exist are skipped, so it is safe to run again.">
        <form onSubmit={submit} noValidate className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Tower" error={form.formState.errors.towerId?.message} required>
              <Select {...form.register('towerId', { onChange: () => form.setValue('wingId', '') })} options={towers.map((t) => ({ value: t.id, label: `${t.name} (${t.code})` }))} placeholder="Select a tower" />
            </FormField>
            <FormField label="Wing" optional>
              <Select {...form.register('wingId')} options={(tower?.wings ?? []).map((w) => ({ value: w.id, label: w.name }))} placeholder={tower?.wings.length ? 'No wing' : 'This tower has no wings'} disabled={!tower?.wings.length} />
            </FormField>
            <FormField label="From floor" error={form.formState.errors.fromFloor?.message} required hint="0 = ground, -1 = basement 1">
              <Input type="number" min={-5} max={200} {...form.register('fromFloor', num)} />
            </FormField>
            <FormField label="To floor" error={form.formState.errors.toFloor?.message} required>
              <Input type="number" min={-5} max={200} {...form.register('toFloor', num)} />
            </FormField>
            <FormField label="Flats per floor" error={form.formState.errors.unitsPerFloor?.message} required>
              <Input type="number" min={1} max={50} {...form.register('unitsPerFloor', num)} />
            </FormField>
            <FormField label="Flat type" error={form.formState.errors.flatType?.message} optional>
              <Input {...form.register('flatType')} placeholder="2BHK" maxLength={20} />
            </FormField>
          </div>
          {count > 0 && (
            <InlineAlert title={`Up to ${count} flats: ${first} … ${last}`}>
              Flat labels will look like {tower?.code ?? 'A'}-{first}. Existing numbers are not touched.
            </InlineAlert>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" loading={mutation.isPending} disabled={!towers.length}>Create flats</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
