import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { FormField } from '@/components/forms/FormField'
import { applyServerErrors } from '@/components/forms/serverErrors'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/dialog'
import { Input, Select } from '@/components/ui/input'
import type { Tower } from '@/features/towers/types'
import { useCreateFlat, useUpdateFlat } from '../hooks'
import type { Flat } from '../types'

/** flats/dto/FlatDtos.CreateFlatRequest / UpdateFlatRequest */
const flatSchema = z.object({
  towerId: z.string().min(1, 'Select a tower'),
  wingId: z.string(),
  floorNumber: z.number({ message: 'Floor is required' }).int().min(-5, 'From -5').max(200, 'Up to 200'),
  flatNumber: z
    .string()
    .trim()
    .min(1, 'Flat number is required')
    .regex(/^[A-Za-z0-9/-]{1,20}$/, 'Flat number may contain letters, digits, / and -')
    .transform((v) => v.toUpperCase()),
  flatType: z.string().trim().max(20, 'At most 20 characters'),
  areaSqft: z.string().trim().refine((v) => v === '' || (/^\d+$/.test(v) && Number(v) > 0), 'Enter a positive whole number'),
})
type FlatForm = z.input<typeof flatSchema>

export function FlatFormDialog({ flat, towers, defaultTowerId, open, onOpenChange }: {
  flat: Flat | null
  towers: Tower[]
  defaultTowerId?: string
  open: boolean
  onOpenChange: (o: boolean) => void
}) {
  const create = useCreateFlat()
  const update = useUpdateFlat()
  const form = useForm<FlatForm>({ resolver: zodResolver(flatSchema) })
  useEffect(() => {
    if (!open) return
    form.reset(
      flat
        ? { towerId: flat.towerId, wingId: flat.wingId ?? '', floorNumber: flat.floorNumber, flatNumber: flat.flatNumber, flatType: flat.flatType ?? '', areaSqft: flat.areaSqft?.toString() ?? '' }
        : { towerId: defaultTowerId ?? towers[0]?.id ?? '', wingId: '', floorNumber: 1, flatNumber: '', flatType: '', areaSqft: '' },
    )
  }, [open, flat, defaultTowerId, towers, form])

  const towerId = useWatch({ control: form.control, name: 'towerId' })
  const tower = towers.find((t) => t.id === towerId)
  const fields = ['towerId', 'wingId', 'floorNumber', 'flatNumber', 'flatType', 'areaSqft'] as const

  const submit = form.handleSubmit((values) => {
    const v = flatSchema.parse(values)
    const body = { wingId: v.wingId || null, floorNumber: v.floorNumber, flatNumber: v.flatNumber, flatType: v.flatType || null, areaSqft: v.areaSqft ? Number(v.areaSqft) : null }
    const onError = (e: unknown) => applyServerErrors(e, form.setError, fields)
    if (flat) {
      update.mutate({ id: flat.id, body }, { onSuccess: (f) => { toast.success(`Flat ${f.label} updated`); onOpenChange(false) }, onError })
    } else {
      create.mutate({ towerId: v.towerId, ...body }, { onSuccess: (f) => { toast.success(`Flat ${f.label} created`); onOpenChange(false) }, onError })
    }
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={flat ? `Edit flat ${flat.label}` : 'Add flat'} description={flat ? undefined : 'Flat numbers are unique within a tower (or wing). Duplicates are rejected.'}>
        <form onSubmit={submit} noValidate className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Tower" error={form.formState.errors.towerId?.message} required>
              <Select {...form.register('towerId', { onChange: () => form.setValue('wingId', '') })} options={towers.map((t) => ({ value: t.id, label: `${t.name} (${t.code})` }))} disabled={!!flat} placeholder="Select a tower" />
            </FormField>
            <FormField label="Wing" optional>
              <Select {...form.register('wingId')} options={(tower?.wings ?? []).map((w) => ({ value: w.id, label: w.name }))} placeholder={tower?.wings.length ? 'No wing' : 'No wings in this tower'} disabled={!tower?.wings.length} />
            </FormField>
            <FormField label="Floor" error={form.formState.errors.floorNumber?.message} required hint="0 = ground, negative = basement">
              <Input type="number" min={-5} max={200} {...form.register('floorNumber', { valueAsNumber: true })} />
            </FormField>
            <FormField label="Flat number" error={form.formState.errors.flatNumber?.message} required>
              <Input {...form.register('flatNumber')} placeholder="1204" className="uppercase" />
            </FormField>
            <FormField label="Flat type" error={form.formState.errors.flatType?.message} optional>
              <Input {...form.register('flatType')} placeholder="2BHK" />
            </FormField>
            <FormField label="Area (sq ft)" error={form.formState.errors.areaSqft?.message} optional>
              <Input {...form.register('areaSqft')} inputMode="numeric" placeholder="1080" />
            </FormField>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" loading={create.isPending || update.isPending}>{flat ? 'Save' : 'Add flat'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
