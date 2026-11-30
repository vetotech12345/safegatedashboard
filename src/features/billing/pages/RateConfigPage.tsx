import { zodResolver } from '@hookform/resolvers/zod'
import { Plus, Trash2 } from 'lucide-react'
import { useEffect } from 'react'
import { useFieldArray, useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'
import { ErrorState, PageSkeleton } from '@/components/feedback/States'
import { FormField } from '@/components/forms/FormField'
import { applyServerErrors } from '@/components/forms/serverErrors'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input, Select } from '@/components/ui/input'
import { useAccess } from '@/hooks/useAccess'
import { optionsFrom } from '@/types/labels'
import { formatDateTime } from '@/utils/format'
import { formatPaise, isAmount, toPaise } from '@/utils/money'
import { useRateConfig, useSaveRateConfig } from '../hooks'
import { CHARGE_BASIS_LABELS } from '../labels'
import { rateConfigSchema, toRateConfigRequest, type RateConfigForm } from '../schemas'
import type { RateConfig } from '../types'

const EXAMPLE_AREAS = [1080, 1450]
const DEFAULT_FORM: RateConfigForm = { components: [{ code: 'MAINT', name: 'Maintenance', basis: 'PER_SQFT', rate: '' }], dueDay: '10' }
const toForm = (c: RateConfig): RateConfigForm => ({
  components: c.components.map((x) => ({ code: x.code, name: x.name, basis: x.basis, rate: x.rate.amount })),
  dueDay: String(c.dueDay),
})

/** Exact example bill in paise: rate (paise per sq ft or per flat) × area is an integer, so nothing is rounded. */
function examplePaise(components: RateConfigForm['components'], area: number): number | null {
  let total = 0
  for (const c of components) {
    if (!isAmount(c.rate ?? '')) return null
    total += c.basis === 'PER_SQFT' ? toPaise(c.rate) * area : toPaise(c.rate)
  }
  return total
}

export function RateConfigPage() {
  const { can } = useAccess()
  const canManage = can('BILLING_MANAGE')
  const config = useRateConfig()
  const save = useSaveRateConfig()
  const form = useForm<RateConfigForm>({ resolver: zodResolver(rateConfigSchema), defaultValues: DEFAULT_FORM })
  const { fields, append, remove } = useFieldArray({ control: form.control, name: 'components' })
  // Load the saved configuration into the form (react-hook-form's store is the external system here).
  useEffect(() => {
    if (config.data) form.reset(toForm(config.data))
  }, [config.data, form])
  const components = useWatch({ control: form.control, name: 'components' }) ?? []
  const errors = form.formState.errors

  if (config.isLoading) return <PageSkeleton />
  if (config.error) return <ErrorState error={config.error} onRetry={() => config.refetch()} />

  const submit = form.handleSubmit((v) =>
    save.mutate(toRateConfigRequest(v), {
      onSuccess: () => toast.success('Rates saved', { description: 'They apply to bills generated from now on.' }),
      onError: (e) => {
        // The server names fields Spring-style ("components[0].rate"); the form uses "components.0.rate".
        const keys = v.components.flatMap((_, i) => ['code', 'name', 'basis', 'rate'].map((f) => [`components[${i}].${f}`, `components.${i}.${f}`] as const))
        applyServerErrors(e, form.setError, ['dueDay', ...keys.map(([, local]) => local)], Object.fromEntries(keys))
      },
    }),
  )

  return (
    <>
      <PageHeader
        title="Maintenance rates"
        description="Charges every bill is made of. Changes apply to bills generated afterwards; existing bills keep their amounts."
        backTo="/society/billing"
        backLabel="Maintenance bills"
        meta={config.data ? <span className="text-xs text-muted-foreground">Last saved {formatDateTime(config.data.updatedAt)}{config.data.updatedBy ? ` by ${config.data.updatedBy}` : ''}</span> : <span className="text-xs text-muted-foreground">Not set yet</span>}
      />
      <form onSubmit={submit} noValidate className="space-y-4">
        <Card className="space-y-3 p-5">
          <h2 className="font-semibold text-heading">Charges</h2>
          {fields.map((f, i) => {
            const e = errors.components?.[i]
            return (
              <fieldset key={f.id} className="grid gap-3 rounded-lg border border-border p-3 sm:grid-cols-[8rem_1fr_9rem_9rem_auto] sm:items-start" aria-label={`Charge ${i + 1}`}>
                <FormField label="Code" error={e?.code?.message} required><Input {...form.register(`components.${i}.code`)} disabled={!canManage} /></FormField>
                <FormField label="Name" error={e?.name?.message} required><Input {...form.register(`components.${i}.name`)} disabled={!canManage} /></FormField>
                <FormField label="Basis" error={e?.basis?.message} required><Select {...form.register(`components.${i}.basis`)} options={optionsFrom(CHARGE_BASIS_LABELS)} disabled={!canManage} /></FormField>
                <FormField label="Rate (₹)" error={e?.rate?.message} required><Input {...form.register(`components.${i}.rate`)} inputMode="decimal" disabled={!canManage} /></FormField>
                {canManage && (
                  <Button variant="ghost" size="sm" className="sm:mt-7" onClick={() => remove(i)} disabled={fields.length === 1} aria-label={`Remove charge ${i + 1}`}><Trash2 /></Button>
                )}
              </fieldset>
            )
          })}
          {errors.components?.root?.message && <p className="text-sm text-danger">{errors.components.root.message}</p>}
          {canManage && fields.length < 10 && (
            <Button variant="outline" size="sm" onClick={() => append({ code: '', name: '', basis: 'PER_FLAT', rate: '' })}><Plus /> Add charge</Button>
          )}
        </Card>
        <Card className="grid gap-4 p-5 sm:grid-cols-[12rem_1fr] sm:items-start">
          <FormField label="Due on day" error={errors.dueDay?.message} required hint="Of the billed month (1–28)">
            <Input {...form.register('dueDay')} inputMode="numeric" disabled={!canManage} />
          </FormField>
          <div className="text-sm" aria-live="polite">
            <p className="font-medium text-heading">Example monthly bill</p>
            {EXAMPLE_AREAS.map((area) => {
              const paise = examplePaise(components, area)
              return <p key={area} className="text-muted-foreground">{area.toLocaleString('en-IN')} sq ft flat: {paise === null ? '—' : formatPaise(paise)}</p>
            })}
          </div>
        </Card>
        {canManage && (
          <div className="flex justify-end">
            <Button type="submit" loading={save.isPending}>Save rates</Button>
          </div>
        )}
      </form>
    </>
  )
}
