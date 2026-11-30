import { zodResolver } from '@hookform/resolvers/zod'
import { Calculator } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'
import { InlineAlert } from '@/components/feedback/States'
import { FormField } from '@/components/forms/FormField'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/dialog'
import { Input, Select, Textarea } from '@/components/ui/input'
import { useResetOnOpen } from '@/hooks/useResetOnOpen'
import { optionsFrom } from '@/types/labels'
import { useCreateRate, useParkingAreas, useParkingSettings, useQuote, useUpdateRate } from '../hooks'
import { BILLING_UNIT_LABELS, RATE_APPLIES_TO_LABELS, VEHICLE_TYPE_LABELS } from '../labels'
import { formatAmount } from '../money'
import { orNull, rateSchema, toIsoOrNull, type RateForm } from '../schemas'
import { isoToLocalDateTime, localDateTimeIn } from '../time'
import type { Rate, VehicleType } from '../types'
import { applyErrorsInline } from './formErrors'
import { QuoteBreakdown } from './PaymentDialogs'

const numOrNull = (v: string) => (v.trim() === '' ? null : Number(v))

/**
 * Create a rate plan, or edit the fields the backend allows to change (code, unit, vehicle type, audience, area and
 * start are fixed). Running sessions keep the price they started with.
 */
export function RateFormDialog({ rate, open, onOpenChange }: { rate?: Rate | null; open: boolean; onOpenChange: (open: boolean) => void }) {
  const create = useCreateRate()
  const update = useUpdateRate()
  const areas = useParkingAreas(false)
  const settings = useParkingSettings()
  const [alert, setAlert] = useResetOnOpen<string | null>(open, null, [rate])
  const form = useForm<RateForm>({ resolver: zodResolver(rateSchema) })
  useEffect(() => {
    if (!open) return
    form.reset(
      rate
        ? {
            code: rate.code, name: rate.name, description: rate.description ?? '', areaId: rate.area?.id ?? '', vehicleType: rate.vehicleType ?? '', appliesTo: rate.appliesTo,
            billingUnit: rate.billingUnit, amount: rate.amount.amount, freeMinutes: String(rate.freeMinutes || ''), gracePeriodMinutes: String(rate.gracePeriodMinutes || ''),
            maxPerDay: rate.maxPerDay?.amount ?? '', overstayHourlyRate: rate.overstayHourlyRate?.amount ?? '', taxPercent: rate.taxPercent ?? '', taxLabel: rate.taxLabel ?? '',
            effectiveFrom: isoToLocalDateTime(rate.effectiveFrom), effectiveUntil: isoToLocalDateTime(rate.effectiveUntil),
          }
        : { code: '', name: '', description: '', areaId: '', vehicleType: 'CAR', appliesTo: 'PUBLIC', billingUnit: 'HOURLY', amount: '', freeMinutes: '', gracePeriodMinutes: '10', maxPerDay: '', overstayHourlyRate: '', taxPercent: '18', taxLabel: 'GST 18%', effectiveFrom: '', effectiveUntil: '' },
    )
  }, [open, rate, form])
  const unit = useWatch({ control: form.control, name: 'billingUnit' })
  const amount = useWatch({ control: form.control, name: 'amount' })
  const errors = form.formState.errors
  const currency = settings.data?.currency ?? 'INR'
  const pending = create.isPending || update.isPending
  const fields = ['code', 'name', 'description', 'areaId', 'vehicleType', 'appliesTo', 'billingUnit', 'amount', 'freeMinutes', 'gracePeriodMinutes', 'maxPerDay', 'overstayHourlyRate', 'taxPercent', 'taxLabel', 'effectiveFrom', 'effectiveUntil']

  const submit = form.handleSubmit((v) => {
    const onError = (e: unknown) => applyErrorsInline(e, form.setError, fields, setAlert)
    if (rate) {
      update.mutate(
        {
          id: rate.id,
          body: {
            name: v.name, description: orNull(v.description), amount: v.amount, freeMinutes: numOrNull(v.freeMinutes) ?? 0, gracePeriodMinutes: numOrNull(v.gracePeriodMinutes) ?? 0,
            ...(v.maxPerDay ? { maxPerDay: v.maxPerDay } : rate.maxPerDay ? { clearMaxPerDay: true } : {}),
            overstayHourlyRate: orNull(v.overstayHourlyRate), taxPercent: orNull(v.taxPercent), taxLabel: orNull(v.taxLabel), effectiveUntil: toIsoOrNull(v.effectiveUntil),
          },
        },
        { onSuccess: (r) => { toast.success(`Rate ${r.code} updated`, { description: 'New sessions and quotes use the new values.' }); onOpenChange(false) }, onError },
      )
    } else {
      create.mutate(
        {
          code: v.code.toUpperCase(), name: v.name, description: orNull(v.description), areaId: v.areaId || null, vehicleType: (v.vehicleType || null) as VehicleType | null,
          appliesTo: v.appliesTo, billingUnit: v.billingUnit, amount: v.amount, freeMinutes: numOrNull(v.freeMinutes), gracePeriodMinutes: numOrNull(v.gracePeriodMinutes),
          maxPerDay: orNull(v.maxPerDay), overstayHourlyRate: orNull(v.overstayHourlyRate), taxPercent: orNull(v.taxPercent), taxLabel: orNull(v.taxLabel),
          effectiveFrom: toIsoOrNull(v.effectiveFrom), effectiveUntil: toIsoOrNull(v.effectiveUntil),
        },
        { onSuccess: (r) => { toast.success(`Rate ${r.code} created`); onOpenChange(false) }, onError },
      )
    }
  })

  const fixed = !!rate
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={rate ? `Edit rate ${rate.code}` : 'New rate plan'} description={rate ? 'Running sessions keep the pricing they started with.' : 'The server prices every session and quote with these values.'} size="xl">
        <form onSubmit={submit} noValidate className="space-y-5">
          {alert && <InlineAlert tone="danger">{alert}</InlineAlert>}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <FormField label="Name" error={errors.name?.message} required className="lg:col-span-2">
              <Input {...form.register('name')} placeholder="Visitor car · hourly" maxLength={80} />
            </FormField>
            <FormField label="Code" error={errors.code?.message} required hint={fixed ? 'Fixed after creation.' : 'Unique, e.g. VIS-CAR-HR'}>
              <Input {...form.register('code')} disabled={fixed} className="uppercase" />
            </FormField>
            <FormField label="Applies to" error={errors.appliesTo?.message} required>
              <Select {...form.register('appliesTo')} disabled={fixed} options={optionsFrom(RATE_APPLIES_TO_LABELS)} />
            </FormField>
            <FormField label="Vehicle type" error={errors.vehicleType?.message}>
              <Select {...form.register('vehicleType')} disabled={fixed} options={optionsFrom(VEHICLE_TYPE_LABELS)} placeholder="All vehicle types" />
            </FormField>
            <FormField label="Parking area" error={errors.areaId?.message}>
              <Select {...form.register('areaId')} disabled={fixed} options={(areas.data ?? []).map((a) => ({ value: a.id, label: a.name }))} placeholder="Any area" />
            </FormField>
          </div>
          <fieldset className="rounded-lg border border-border p-4">
            <legend className="px-1 text-sm font-medium text-heading">Price</legend>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <FormField label="Billing unit" error={errors.billingUnit?.message} required>
                <Select {...form.register('billingUnit')} disabled={fixed} options={optionsFrom(BILLING_UNIT_LABELS)} />
              </FormField>
              <FormField label={`Base rate (${currency})`} error={errors.amount?.message} required hint={amount ? `${formatAmount(amount, currency)} per ${unit === 'HOURLY' ? 'hour' : unit === 'DAILY' ? 'day' : '30 days'}` : undefined}>
                <Input {...form.register('amount')} inputMode="decimal" placeholder="30.00" />
              </FormField>
              <FormField label="Daily cap" error={errors.maxPerDay?.message} optional hint={unit === 'HOURLY' ? 'Most a vehicle pays per 24 h.' : 'Hourly plans only.'}>
                <Input {...form.register('maxPerDay')} inputMode="decimal" disabled={unit !== 'HOURLY'} />
              </FormField>
              <FormField label="Free minutes" error={errors.freeMinutes?.message} optional hint="Deducted before billing.">
                <Input {...form.register('freeMinutes')} inputMode="numeric" />
              </FormField>
              <FormField label="Grace period (min)" error={errors.gracePeriodMinutes?.message} optional hint="A started unit is billed only after this.">
                <Input {...form.register('gracePeriodMinutes')} inputMode="numeric" />
              </FormField>
              <FormField label="Overstay per hour" error={errors.overstayHourlyRate?.message} optional hint="After the permitted time.">
                <Input {...form.register('overstayHourlyRate')} inputMode="decimal" />
              </FormField>
              <FormField label="Tax %" error={errors.taxPercent?.message} optional>
                <Input {...form.register('taxPercent')} inputMode="decimal" placeholder="18" />
              </FormField>
              <FormField label="Tax label" error={errors.taxLabel?.message} optional>
                <Input {...form.register('taxLabel')} maxLength={30} placeholder="GST 18%" />
              </FormField>
            </div>
            <p className="mt-3 text-xs text-muted-foreground">The society grace period ({settings.data?.freeGraceMinutes ?? '…'} min, in parking settings) makes short stays free.</p>
          </fieldset>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Effective from" error={errors.effectiveFrom?.message} optional hint={fixed ? 'Fixed after creation.' : 'Empty = now'}>
              <Input type="datetime-local" {...form.register('effectiveFrom')} disabled={fixed} />
            </FormField>
            <FormField label="Effective until" error={errors.effectiveUntil?.message} optional hint="Empty = no end">
              <Input type="datetime-local" {...form.register('effectiveUntil')} />
            </FormField>
          </div>
          <FormField label="Description" error={errors.description?.message} optional>
            <Textarea {...form.register('description')} rows={2} maxLength={300} />
          </FormField>
          <DialogFooter>
            <Button variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>Cancel</Button>
            <Button type="submit" loading={pending}>{rate ? 'Save rate' : 'Create rate'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/** Fee preview from POST /parking/quotes (server pricing; the dashboard never calculates fees). */
export function QuotePreviewDialog({ rate, onOpenChange }: { rate: Rate | null; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={!!rate} onOpenChange={onOpenChange}>
      {/* Keyed by the rate: each opening starts with fresh sample times and no old quote (the page passes a snapshot). */}
      {rate && <QuotePreviewContent key={rate.id} rate={rate} onOpenChange={onOpenChange} />}
    </Dialog>
  )
}

function QuotePreviewContent({ rate, onOpenChange }: { rate: Rate; onOpenChange: (open: boolean) => void }) {
  const quote = useQuote()
  const [from, setFrom] = useState(() => localDateTimeIn(0))
  const [until, setUntil] = useState(() => localDateTimeIn(rate.billingUnit === 'MONTHLY' ? 24 * 30 : rate.billingUnit === 'DAILY' ? 26 : 2.25))
  const [vehicleType, setVehicleType] = useState<string>(rate.vehicleType ?? 'CAR')
  const invalid = !from || !until || Date.parse(until) <= Date.parse(from)
  return (
    <DialogContent title={`Fee preview · ${rate.code}`} description="An estimate computed by the server for a sample stay. It is not a bill." size="md">
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (!invalid) quote.mutate({ rateId: rate.id, vehicleType: (vehicleType || null) as VehicleType | null, from: new Date(from).toISOString(), until: new Date(until).toISOString() })
        }}
        className="space-y-4"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Arrival" required>
            <Input type="datetime-local" value={from} onChange={(e) => setFrom(e.target.value)} />
          </FormField>
          <FormField label="Departure" required error={invalid && from && until ? 'Must be after the arrival' : undefined}>
            <Input type="datetime-local" value={until} onChange={(e) => setUntil(e.target.value)} />
          </FormField>
          <FormField label="Vehicle type">
            <Select value={vehicleType} onChange={(e) => setVehicleType(e.target.value)} options={optionsFrom(VEHICLE_TYPE_LABELS)} disabled={!!rate.vehicleType} />
          </FormField>
        </div>
        {quote.error && <InlineAlert tone="danger">{quote.error.message}</InlineAlert>}
        {quote.data && <QuoteBreakdown quote={quote.data} totalLabel="Estimated total" />}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Close</Button>
          <Button type="submit" loading={quote.isPending} disabled={invalid}>
            <Calculator /> Calculate
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  )
}
