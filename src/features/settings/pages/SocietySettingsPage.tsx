import { zodResolver } from '@hookform/resolvers/zod'
import { DoorClosed } from 'lucide-react'
import { useEffect } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { FormField } from '@/components/forms/FormField'
import { applyServerErrors } from '@/components/forms/serverErrors'
import { ErrorState, PageSkeleton } from '@/components/feedback/States'
import { StatusBadge } from '@/components/feedback/StatusBadge'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { Input, Textarea } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useGates } from '@/features/guards/hooks'
import { SocietyParkingSummary } from '@/features/parking/components/SocietyParkingSummary'
import { useSociety, useSocietySettings, useUpdateSociety, useUpdateSocietySettings } from '@/features/societies/hooks'
import { settingsSchema, societyUpdateSchema, type SettingsForm, type SocietyUpdateForm } from '@/features/societies/schemas'
import type { DeliveryCategoryCode, Society } from '@/features/societies/types'
import { useAccess } from '@/hooks/useAccess'
import { useListParams } from '@/hooks/useListParams'
import { DELIVERY_CATEGORY_LABELS, GATE_TYPE_LABELS, SUBSCRIPTION_PLAN_LABELS } from '@/types/labels'
import { formatDate } from '@/utils/format'

const nullIfEmpty = (v: string | undefined) => (v && v.trim() ? v.trim() : null)

function SocietyInfoForm({ society }: { society: Society }) {
  const update = useUpdateSociety(society.id)
  const form = useForm<SocietyUpdateForm>({ resolver: zodResolver(societyUpdateSchema) })
  useEffect(() => {
    form.reset({
      name: society.name, addressLine1: society.addressLine1, addressLine2: society.addressLine2 ?? '', city: society.city, state: society.state,
      pinCode: society.pinCode, country: society.country ?? '', contactPhone: society.contactPhone ?? '', contactEmail: society.contactEmail ?? '', timeZone: society.timeZone ?? '',
    })
  }, [society, form])
  const e = form.formState.errors
  const submit = form.handleSubmit((values) => {
    const v = societyUpdateSchema.parse(values)
    update.mutate(
      { ...v, addressLine2: nullIfEmpty(v.addressLine2), country: nullIfEmpty(v.country), contactPhone: nullIfEmpty(v.contactPhone), contactEmail: nullIfEmpty(v.contactEmail), timeZone: nullIfEmpty(v.timeZone) },
      { onSuccess: () => toast.success('Society information saved'), onError: (err) => applyServerErrors(err, form.setError, Object.keys(values)) },
    )
  })
  return (
    <form onSubmit={submit} noValidate>
      <Card className="max-w-3xl">
        <CardHeader>
          <div>
            <CardTitle>Society information</CardTitle>
            <CardDescription>Code {society.code} · {SUBSCRIPTION_PLAN_LABELS[society.subscriptionPlan]} plan{society.subscriptionValidUntil ? ` until ${formatDate(society.subscriptionValidUntil)}` : ''}</CardDescription>
          </div>
          <StatusBadge status={society.status} />
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <FormField label="Society name" error={e.name?.message} required className="sm:col-span-2"><Input {...form.register('name')} /></FormField>
          <FormField label="Address" error={e.addressLine1?.message} required className="sm:col-span-2"><Input {...form.register('addressLine1')} /></FormField>
          <FormField label="Address line 2" error={e.addressLine2?.message} optional className="sm:col-span-2"><Input {...form.register('addressLine2')} /></FormField>
          <FormField label="City" error={e.city?.message} required><Input {...form.register('city')} /></FormField>
          <FormField label="State" error={e.state?.message} required><Input {...form.register('state')} /></FormField>
          <FormField label="PIN code" error={e.pinCode?.message} required><Input {...form.register('pinCode')} /></FormField>
          <FormField label="Country" error={e.country?.message} optional><Input {...form.register('country')} /></FormField>
          <FormField label="Contact number" error={e.contactPhone?.message} optional><Input type="tel" {...form.register('contactPhone')} /></FormField>
          <FormField label="Contact email" error={e.contactEmail?.message} optional><Input type="email" {...form.register('contactEmail')} /></FormField>
          <FormField label="Time zone" error={e.timeZone?.message} optional><Input {...form.register('timeZone')} /></FormField>
        </CardContent>
        <CardFooter className="justify-end">
          <Button type="submit" loading={update.isPending} disabled={!form.formState.isDirty}>Save</Button>
        </CardFooter>
      </Card>
    </form>
  )
}

const toLines = (items: string[]) => items.join('\n')
const fromLines = (text: string) => [...new Set(text.split('\n').map((l) => l.trim()).filter(Boolean))]

function RulesForm({ societyId }: { societyId: string }) {
  const settings = useSocietySettings(societyId)
  const update = useUpdateSocietySettings(societyId)
  const form = useForm<SettingsForm>({ resolver: zodResolver(settingsSchema) })
  useEffect(() => {
    if (settings.data) {
      const s = settings.data
      form.reset({ ...s, visitPurposes: toLines(s.visitPurposes), deliveryCompanies: toLines(s.deliveryCompanies), deliveryApprovalRules: s.deliveryApprovalRules as Record<string, boolean> })
    }
  }, [settings.data, form])
  if (settings.isLoading) return <PageSkeleton />
  if (settings.error) return <ErrorState error={settings.error} onRetry={() => settings.refetch()} />
  const e = form.formState.errors
  const num = { valueAsNumber: true }
  const submit = form.handleSubmit((v) => {
    const purposes = fromLines(v.visitPurposes)
    const companies = fromLines(v.deliveryCompanies)
    if (purposes.length > 30) return form.setError('visitPurposes', { message: 'At most 30 purposes' })
    if (companies.length > 50) return form.setError('deliveryCompanies', { message: 'At most 50 companies' })
    update.mutate(
      { ...v, visitPurposes: purposes, deliveryCompanies: companies, deliveryApprovalRules: v.deliveryApprovalRules as Partial<Record<DeliveryCategoryCode, boolean>> },
      { onSuccess: () => toast.success('Rules saved', { description: 'The mobile app picks them up on its next refresh.' }), onError: (err) => applyServerErrors(err, form.setError, Object.keys(v)) },
    )
  })
  return (
    <form onSubmit={submit} noValidate>
      <Card className="max-w-3xl">
        <CardHeader>
          <div>
            <CardTitle>Visitor and delivery rules</CardTitle>
            <CardDescription>Used by the backend when guards register visitors and deliveries.</CardDescription>
          </div>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Invite validity (hours)" error={e.maxInviteValidityHours?.message} required hint="Longest window a resident can pre-approve (1–720)">
              <Input type="number" min={1} max={720} {...form.register('maxInviteValidityHours', num)} />
            </FormField>
            <FormField label="Approval timeout (seconds)" error={e.approvalTimeoutSeconds?.message} required hint="How long the app waits for a resident (30–3600)">
              <Input type="number" min={30} max={3600} {...form.register('approvalTimeoutSeconds', num)} />
            </FormField>
            <FormField label="Pending request expiry (minutes)" error={e.pendingVisitorExpiryMinutes?.message} required hint="Unanswered walk-ins expire after (5–1440)">
              <Input type="number" min={5} max={1440} {...form.register('pendingVisitorExpiryMinutes', num)} />
            </FormField>
            <FormField label="Visitor data retention (days)" error={e.visitorRetentionDays?.message} required hint="30–3650">
              <Input type="number" min={30} max={3650} {...form.register('visitorRetentionDays', num)} />
            </FormField>
          </div>
          <fieldset>
            <legend className="mb-1 text-sm font-medium text-heading">Deliveries that need resident approval</legend>
            <p className="mb-3 text-xs text-muted-foreground">Other categories are approved automatically at the gate.</p>
            <Controller
              control={form.control}
              name="deliveryApprovalRules"
              render={({ field }) => (
                <div className="grid gap-2 sm:grid-cols-2">
                  {Object.entries(DELIVERY_CATEGORY_LABELS).map(([code, label]) => (
                    <label key={code} className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2.5">
                      <span className="text-sm text-heading">{label}</span>
                      <Switch checked={field.value?.[code] ?? true} onCheckedChange={(c) => field.onChange({ ...field.value, [code]: c })} aria-label={`${label} needs approval`} />
                    </label>
                  ))}
                </div>
              )}
            />
          </fieldset>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Visit purposes" error={e.visitPurposes?.message} optional hint="One per line, shown to guards">
              <Textarea rows={6} {...form.register('visitPurposes')} />
            </FormField>
            <FormField label="Delivery companies" error={e.deliveryCompanies?.message} optional hint="One per line">
              <Textarea rows={6} {...form.register('deliveryCompanies')} />
            </FormField>
          </div>
        </CardContent>
        <CardFooter className="justify-end">
          <Button type="submit" loading={update.isPending} disabled={!form.formState.isDirty}>Save rules</Button>
        </CardFooter>
      </Card>
    </form>
  )
}

function GatesSummary() {
  const gates = useGates()
  return (
    <Card className="max-w-3xl">
      <CardHeader>
        <div>
          <CardTitle>Gate configuration</CardTitle>
          <CardDescription>Gates where guards record entries.</CardDescription>
        </div>
        <Button variant="outline" size="sm" asChild><Link to="/society/gates"><DoorClosed /> Manage gates</Link></Button>
      </CardHeader>
      <CardContent>
        <ul className="divide-y divide-border">
          {(gates.data ?? []).map((g) => (
            <li key={g.id} className="flex items-center justify-between py-2 text-sm">
              <span className="text-heading">{g.name} <span className="text-muted-foreground">· {GATE_TYPE_LABELS[g.gateType]}</span></span>
              <StatusBadge status={g.status} />
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  )
}

export function SocietySettingsPage() {
  const { societyId, can } = useAccess()
  const society = useSociety(societyId)
  const list = useListParams()
  const tab = ['info', 'rules', 'gates', 'parking'].includes(list.filters.tab ?? '') ? list.filters.tab! : 'info'
  return (
    <>
      <PageHeader
        title="Society settings"
        description="Details and rules for this society. Personal preferences are under My profile."
        actions={<Button variant="outline" asChild><Link to="/profile">My profile</Link></Button>}
      />
      <Tabs value={tab} onValueChange={(v) => list.setFilter('tab', v === 'info' ? undefined : v)}>
        <TabsList className="mb-4">
          <TabsTrigger value="info">Society information</TabsTrigger>
          <TabsTrigger value="rules">Visitor & delivery rules</TabsTrigger>
          <TabsTrigger value="gates">Gates</TabsTrigger>
          {can('PARKING_VIEW') && <TabsTrigger value="parking">Parking</TabsTrigger>}
        </TabsList>
        <TabsContent value="info" className="mt-0">
          {society.isLoading ? <PageSkeleton /> : society.error || !society.data ? <ErrorState error={society.error} onRetry={() => society.refetch()} /> : <SocietyInfoForm society={society.data} />}
        </TabsContent>
        <TabsContent value="rules" className="mt-0">{societyId && <RulesForm societyId={societyId} />}</TabsContent>
        <TabsContent value="gates" className="mt-0"><GatesSummary /></TabsContent>
        {can('PARKING_VIEW') && (
          <TabsContent value="parking" className="mt-0 space-y-4">
            <SocietyParkingSummary manageLink />
            {can('PARKING_SETTINGS_MANAGE') && (
              <Button asChild>
                <Link to="/society/parking/settings">Edit parking settings</Link>
              </Button>
            )}
          </TabsContent>
        )}
      </Tabs>
    </>
  )
}
