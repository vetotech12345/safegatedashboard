import { zodResolver } from '@hookform/resolvers/zod'
import { Save, Undo2 } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { Controller, useForm, type Control } from 'react-hook-form'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/feedback/ConfirmDialog'
import { ErrorState, InlineAlert, NotAvailable, PageSkeleton } from '@/components/feedback/States'
import { FormField } from '@/components/forms/FormField'
import { applyServerErrors } from '@/components/forms/serverErrors'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input, Label, Select, Textarea } from '@/components/ui/input'
import { Checkbox, Switch } from '@/components/ui/switch'
import { useAccess } from '@/hooks/useAccess'
import { optionsFrom } from '@/types/labels'
import { formatDateTime, formatNumber } from '@/utils/format'
import { useParkingSettings, useUpdateParkingSettings } from '../hooks'
import { NUMBER_FORMAT_LABELS, PAYMENT_METHOD_LABELS, VEHICLE_TYPE_LABELS } from '../labels'
import { lines, settingsSchema, type SettingsForm } from '../schemas'
import { MANUAL_PAYMENT_METHODS, VEHICLE_TYPES, type ParkingSettings } from '../types'

type BoolField = 'visitorParkingEnabled' | 'visitorParkingAutoApprove' | 'paidParkingEnabled' | 'externalPaidParkingAllowed' | 'residentEntryRequiresPermit' | 'paymentRequiredBeforeExit' | 'emergencyOverrideAllowed'

function SwitchRow({ control, name, label, description, disabled }: { control: Control<SettingsForm>; name: BoolField; label: string; description: ReactNode; disabled?: boolean }) {
  const id = `setting-${name}`
  return (
    <div className="flex items-start justify-between gap-4 py-3">
      <div className="min-w-0">
        <Label htmlFor={id}>{label}</Label>
        <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>
      </div>
      <Controller control={control} name={name} render={({ field }) => <Switch id={id} checked={field.value} onCheckedChange={field.onChange} disabled={disabled} className="mt-0.5" />} />
    </div>
  )
}

function toForm(s: ParkingSettings): SettingsForm {
  return {
    visitorParkingEnabled: s.visitorParkingEnabled,
    visitorParkingAutoApprove: s.visitorParkingAutoApprove,
    maxVisitorParkingHours: s.maxVisitorParkingHours,
    paidParkingEnabled: s.paidParkingEnabled,
    externalPaidParkingAllowed: s.externalPaidParkingAllowed,
    freeGraceMinutes: s.freeGraceMinutes,
    maxVehiclesPerFlat: s.maxVehiclesPerFlat,
    maxTemporaryPermitDays: s.maxTemporaryPermitDays,
    residentEntryRequiresPermit: s.residentEntryRequiresPermit,
    paymentRequiredBeforeExit: s.paymentRequiredBeforeExit,
    emergencyOverrideAllowed: s.emergencyOverrideAllowed,
    vehicleNumberFormat: s.vehicleNumberFormat,
    allowedVehicleTypes: s.allowedVehicleTypes,
    acceptedPaymentMethods: s.acceptedPaymentMethods.filter((m) => MANUAL_PAYMENT_METHODS.includes(m)) as SettingsForm['acceptedPaymentMethods'],
    currency: s.currency,
    rules: s.rules.join('\n'),
  }
}

const FIELDS = ['visitorParkingEnabled', 'visitorParkingAutoApprove', 'maxVisitorParkingHours', 'paidParkingEnabled', 'externalPaidParkingAllowed', 'freeGraceMinutes', 'maxVehiclesPerFlat', 'maxTemporaryPermitDays', 'residentEntryRequiresPermit', 'paymentRequiredBeforeExit', 'emergencyOverrideAllowed', 'vehicleNumberFormat', 'allowedVehicleTypes', 'acceptedPaymentMethods', 'currency', 'rules']

export function ParkingSettingsPage() {
  const { can, societyId, societyName } = useAccess()
  const settings = useParkingSettings()
  const mutation = useUpdateParkingSettings()
  const [confirming, setConfirming] = useState<SettingsForm | null>(null)
  const data = settings.data
  // `values` fills the form on the first render with server data and follows later server updates.
  const values = useMemo(() => (data ? toForm(data) : undefined), [data])
  const form = useForm<SettingsForm>({ resolver: zodResolver(settingsSchema), values })
  const canEdit = can('PARKING_SETTINGS_MANAGE')
  const errors = form.formState.errors
  const dirty = form.formState.isDirty
  const changed = Object.keys(form.formState.dirtyFields).length

  if (settings.isLoading) return <PageSkeleton />
  if (settings.error || !data) return <ErrorState error={settings.error} onRetry={() => settings.refetch()} />
  const cap = data.capacity

  const save = (v: SettingsForm) =>
    societyId &&
    mutation.mutate(
      { societyId, body: { ...v, currency: v.currency.toUpperCase(), rules: lines(v.rules) } },
      {
        onSuccess: (saved) => {
          toast.success('Parking settings saved', { description: 'Guards and residents see the new rules on their next refresh.' })
          form.reset(toForm(saved))
          setConfirming(null)
        },
        onError: (e) => {
          setConfirming(null)
          applyServerErrors(e, form.setError, FIELDS)
        },
      },
    )

  return (
    <>
      <PageHeader
        title="Parking settings"
        description={`${societyName ?? 'Society'} · last changed ${data.updatedAt ? formatDateTime(data.updatedAt) : 'never (defaults)'}`}
        actions={
          canEdit && (
            <>
              <Button variant="outline" disabled={!dirty || mutation.isPending} onClick={() => form.reset(toForm(data))}>
                <Undo2 /> Cancel changes
              </Button>
              <Button disabled={!dirty} loading={mutation.isPending} onClick={form.handleSubmit((v) => setConfirming(v))}>
                <Save /> Save settings
              </Button>
            </>
          )
        }
      />
      {!canEdit && <InlineAlert className="mb-4">You can view these settings; changing them needs the parking settings permission.</InlineAlert>}
      <form onSubmit={form.handleSubmit((v) => setConfirming(v))} noValidate>
        <fieldset disabled={!canEdit || mutation.isPending} className="grid gap-4 xl:grid-cols-2">
          <Card>
            <CardHeader>
              <div className="min-w-0">
                <CardTitle>Visitor parking</CardTitle>
                <CardDescription>Residents book visitor parking in the app; guards admit the vehicle.</CardDescription>
              </div>
            </CardHeader>
            <CardContent className="divide-y divide-border pt-0">
              <SwitchRow control={form.control} name="visitorParkingEnabled" label="Visitor parking" description="Residents can request a visitor slot for a guest's vehicle." />
              <SwitchRow control={form.control} name="visitorParkingAutoApprove" label="Approve automatically" description="Requests that fit a free visitor slot are approved and allocated at once. Off = the office decides each request." />
              <div className="py-3">
                <FormField label="Maximum visitor parking (hours)" error={errors.maxVisitorParkingHours?.message} hint="1–168 hours per visit.">
                  <Input type="number" min={1} max={168} className="block w-32" {...form.register('maxVisitorParkingHours', { valueAsNumber: true })} />
                </FormField>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="min-w-0">
                <CardTitle>Paid parking</CardTitle>
                <CardDescription>Charges are always computed by the server from the <Link className="text-primary hover:underline" to="/society/parking/rates">rate plans</Link>.</CardDescription>
              </div>
            </CardHeader>
            <CardContent className="divide-y divide-border pt-0">
              <SwitchRow control={form.control} name="paidParkingEnabled" label="Paid parking" description="Guards can start paid sessions in paid bays." />
              <SwitchRow control={form.control} name="externalPaidParkingAllowed" label="Public (external) paid parking" description="Vehicles with no link to the society may use the paid bays." />
              <SwitchRow control={form.control} name="paymentRequiredBeforeExit" label="Payment required before exit" description="A vehicle with charges outstanding cannot leave until it pays. Off = it may leave and a pending payment is recorded." />
              <div className="grid gap-4 py-3 sm:grid-cols-2">
                <FormField label="Free grace period (minutes)" error={errors.freeGraceMinutes?.message} hint="A paid stay up to this long is free (drop-offs).">
                  <Input type="number" min={0} max={240} className="block w-32" {...form.register('freeGraceMinutes', { valueAsNumber: true })} />
                </FormField>
                <FormField label="Currency" error={errors.currency?.message} hint="ISO code. INR is shown as ₹.">
                  <Input className="block w-32 uppercase" maxLength={3} {...form.register('currency')} />
                </FormField>
              </div>
              <Controller
                control={form.control}
                name="acceptedPaymentMethods"
                render={({ field }) => (
                  <fieldset className="space-y-2 py-3">
                    <legend className="text-sm font-medium text-heading">Accepted payment methods</legend>
                    <p className="text-xs text-muted-foreground">Gate and office methods. None ticked = all of them.</p>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {MANUAL_PAYMENT_METHODS.map((m) => (
                        <div key={m} className="flex items-center gap-2">
                          <Checkbox id={`method-${m}`} checked={(field.value ?? []).includes(m as never)} onCheckedChange={(c) => field.onChange(c === true ? [...(field.value ?? []), m] : (field.value ?? []).filter((x) => x !== m))} />
                          <Label htmlFor={`method-${m}`} className="font-normal">{PAYMENT_METHOD_LABELS[m]}</Label>
                        </div>
                      ))}
                      <div className="flex items-center gap-2 opacity-60">
                        <Checkbox id="method-online" checked={data.onlinePaymentEnabled} disabled />
                        <Label htmlFor="method-online" className="font-normal">Online payment — not available (no provider configured)</Label>
                      </div>
                    </div>
                    {errors.acceptedPaymentMethods && <p className="text-xs font-medium text-danger" role="alert">{errors.acceptedPaymentMethods.message}</p>}
                  </fieldset>
                )}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="min-w-0">
                <CardTitle>Residents & vehicles</CardTitle>
                <CardDescription>Registration rules for resident vehicles and permits.</CardDescription>
              </div>
            </CardHeader>
            <CardContent className="divide-y divide-border pt-0">
              <SwitchRow control={form.control} name="residentEntryRequiresPermit" label="Resident entry needs a permit" description="Approved resident vehicles also need a valid permit or slot. Off = approval is enough (the guard still verifies)." />
              <div className="grid gap-4 py-3 sm:grid-cols-2">
                <FormField label="Vehicles per flat" error={errors.maxVehiclesPerFlat?.message} hint="1–20 active resident vehicles.">
                  <Input type="number" min={1} max={20} className="block w-32" {...form.register('maxVehiclesPerFlat', { valueAsNumber: true })} />
                </FormField>
                <FormField label="Longest temporary permit (days)" error={errors.maxTemporaryPermitDays?.message} hint="1–365 days.">
                  <Input type="number" min={1} max={365} className="block w-32" {...form.register('maxTemporaryPermitDays', { valueAsNumber: true })} />
                </FormField>
                <FormField label="Vehicle number format" error={errors.vehicleNumberFormat?.message}>
                  <Select {...form.register('vehicleNumberFormat')} options={optionsFrom(NUMBER_FORMAT_LABELS)} />
                </FormField>
              </div>
              <Controller
                control={form.control}
                name="allowedVehicleTypes"
                render={({ field }) => (
                  <fieldset className="space-y-2 py-3">
                    <legend className="text-sm font-medium text-heading">Allowed vehicle types</legend>
                    <p className="text-xs text-muted-foreground">None ticked = all types are allowed.</p>
                    <div className="flex flex-wrap gap-x-5 gap-y-2">
                      {VEHICLE_TYPES.map((t) => (
                        <div key={t} className="flex items-center gap-2">
                          <Checkbox id={`type-${t}`} checked={(field.value ?? []).includes(t)} onCheckedChange={(c) => field.onChange(c === true ? [...(field.value ?? []), t] : (field.value ?? []).filter((x) => x !== t))} />
                          <Label htmlFor={`type-${t}`} className="font-normal">{VEHICLE_TYPE_LABELS[t]}</Label>
                        </div>
                      ))}
                    </div>
                  </fieldset>
                )}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="min-w-0">
                <CardTitle>Gate & rules</CardTitle>
                <CardDescription>Shown to residents and guards in the app.</CardDescription>
              </div>
            </CardHeader>
            <CardContent className="divide-y divide-border pt-0">
              <SwitchRow control={form.control} name="emergencyOverrideAllowed" label="Emergency override at the gate" description="Guards may admit an unauthorised emergency vehicle with a reason. Every override is flagged, audited and reported to the admins." />
              <div className="py-3">
                <FormField label="Parking rules" error={errors.rules?.message} hint="One rule per line, up to 30.">
                  <Textarea rows={5} {...form.register('rules')} />
                </FormField>
              </div>
            </CardContent>
          </Card>
        </fieldset>
      </form>

      <section className="mt-4 grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <div className="min-w-0">
              <CardTitle>Capacity</CardTitle>
              <CardDescription>Derived from the slot inventory (read-only). Change it under <Link className="text-primary hover:underline" to="/society/parking/areas">Areas & slots</Link>.</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {[
                ['Total slots', cap.totalSlots],
                ['Resident', cap.residentSlots],
                ['Visitor', cap.visitorSlots],
                ['Paid', cap.paidSlots],
                ['Society & reserved', cap.reservedSlots],
                ['Out of service', cap.outOfServiceSlots],
              ].map(([label, value]) => (
                <div key={label as string} className="rounded-lg bg-surface-muted px-3 py-2">
                  <dt className="text-xs text-muted-foreground">{label}</dt>
                  <dd className="tabular text-lg font-semibold text-heading">{formatNumber(value as number)}</dd>
                </div>
              ))}
            </dl>
          </CardContent>
        </Card>
        <NotAvailable title="Not configurable here">
          The backend has no separate settings for society-owned vehicle parking, reserved staff parking or extra entry/exit policies. Use slots with the usage Society, Staff, Service, Emergency or Society reserved, and permits for society vehicles (see Society & common parking).
        </NotAvailable>
      </section>

      <ConfirmDialog
        open={!!confirming}
        onOpenChange={(o) => !o && setConfirming(null)}
        title="Save parking settings?"
        description={`${changed} setting${changed === 1 ? '' : 's'} changed. The new rules apply at the gate and in the app straight away; running sessions keep their price.`}
        confirmLabel="Save settings"
        loading={mutation.isPending}
        onConfirm={() => confirming && save(confirming)}
      />
    </>
  )
}
