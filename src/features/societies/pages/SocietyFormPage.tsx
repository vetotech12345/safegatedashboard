import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'
import { FormField } from '@/components/forms/FormField'
import { applyServerErrors } from '@/components/forms/serverErrors'
import { ErrorState, PageSkeleton } from '@/components/feedback/States'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { Input, Select } from '@/components/ui/input'
import { SUBSCRIPTION_PLAN_LABELS, optionsFrom } from '@/types/labels'
import { useCreateSociety, useSociety, useUpdateSociety } from '../hooks'
import { societyCreateSchema, type SocietyCreateForm } from '../schemas'

const FIELDS = ['code', 'name', 'addressLine1', 'addressLine2', 'city', 'state', 'pinCode', 'country', 'contactPhone', 'contactEmail', 'timeZone', 'subscriptionPlan', 'subscriptionValidUntil'] as const

const EMPTY: SocietyCreateForm = {
  code: '',
  name: '',
  addressLine1: '',
  addressLine2: '',
  city: '',
  state: '',
  pinCode: '',
  country: 'India',
  contactPhone: '',
  contactEmail: '',
  timeZone: 'Asia/Kolkata',
  subscriptionPlan: 'TRIAL',
  subscriptionValidUntil: '',
}

const nullIfEmpty = (v: string | undefined) => (v && v.trim() ? v.trim() : null)

export function SocietyFormPage() {
  const { id } = useParams()
  const editing = !!id
  const navigate = useNavigate()
  const society = useSociety(id)
  const create = useCreateSociety()
  const update = useUpdateSociety(id ?? '')

  // Editing reuses the create schema; code and subscription are read-only here (code is immutable in the backend).
  const form = useForm<SocietyCreateForm>({ resolver: zodResolver(societyCreateSchema), defaultValues: EMPTY })
  const { register, handleSubmit, reset, formState, setError } = form
  const errors = formState.errors

  useEffect(() => {
    if (society.data) {
      const s = society.data
      reset({
        code: s.code,
        name: s.name,
        addressLine1: s.addressLine1,
        addressLine2: s.addressLine2 ?? '',
        city: s.city,
        state: s.state,
        pinCode: s.pinCode,
        country: s.country ?? '',
        contactPhone: s.contactPhone ?? '',
        contactEmail: s.contactEmail ?? '',
        timeZone: s.timeZone ?? 'Asia/Kolkata',
        subscriptionPlan: s.subscriptionPlan,
        subscriptionValidUntil: s.subscriptionValidUntil ?? '',
      })
    }
  }, [society.data, reset])

  const onSubmit = handleSubmit((values) => {
    const parsed = societyCreateSchema.parse(values)
    const details = {
      name: parsed.name,
      addressLine1: parsed.addressLine1,
      addressLine2: nullIfEmpty(parsed.addressLine2),
      city: parsed.city,
      state: parsed.state,
      pinCode: parsed.pinCode,
      country: nullIfEmpty(parsed.country),
      contactPhone: nullIfEmpty(parsed.contactPhone),
      contactEmail: nullIfEmpty(parsed.contactEmail),
      timeZone: nullIfEmpty(parsed.timeZone),
    }
    const onError = (e: unknown) => applyServerErrors(e, setError, FIELDS)
    if (editing) {
      update.mutate(details, {
        onSuccess: (s) => {
          toast.success(`${s.name} updated`)
          navigate(`/admin/societies/${s.id}`)
        },
        onError,
      })
    } else {
      create.mutate(
        { ...details, code: parsed.code, subscriptionPlan: parsed.subscriptionPlan, subscriptionValidUntil: nullIfEmpty(parsed.subscriptionValidUntil) },
        {
          onSuccess: (s) => {
            toast.success(`${s.name} created`, { description: 'Next: assign a society administrator.' })
            navigate(`/admin/societies/${s.id}`)
          },
          onError,
        },
      )
    }
  })

  if (editing && society.isLoading) return <PageSkeleton />
  if (editing && society.error) return <ErrorState error={society.error} onRetry={() => society.refetch()} />

  return (
    <>
      <PageHeader
        title={editing ? `Edit ${society.data?.name ?? 'society'}` : 'New society'}
        description={editing ? 'Update the society details. The society code cannot be changed.' : 'Register a residential society on the platform.'}
        backTo={editing ? `/admin/societies/${id}` : '/admin/societies'}
      />
      <form onSubmit={onSubmit} noValidate className="max-w-3xl">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Society details</CardTitle>
              <CardDescription>Shown to residents and guards in the mobile app.</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <FormField label="Society name" error={errors.name?.message} required className="sm:col-span-2">
              <Input {...register('name')} autoComplete="organization" placeholder="Sunrise Residency" />
            </FormField>
            <FormField label="Society code" error={errors.code?.message} required hint={editing ? 'Cannot be changed' : '3–20 letters, digits or hyphens. Must be unique.'}>
              <Input {...register('code')} placeholder="SUNRISE" disabled={editing} className="uppercase" />
            </FormField>
            <FormField label="Contact number" error={errors.contactPhone?.message} optional>
              <Input {...register('contactPhone')} type="tel" autoComplete="tel" placeholder="020 2456 7890" />
            </FormField>
            <FormField label="Contact email" error={errors.contactEmail?.message} optional className="sm:col-span-2">
              <Input {...register('contactEmail')} type="email" autoComplete="email" placeholder="office@society.example.com" />
            </FormField>
          </CardContent>

          <CardHeader className="border-t border-border">
            <CardTitle>Address</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <FormField label="Address" error={errors.addressLine1?.message} required className="sm:col-span-2">
              <Input {...register('addressLine1')} autoComplete="address-line1" />
            </FormField>
            <FormField label="Address line 2" error={errors.addressLine2?.message} optional className="sm:col-span-2">
              <Input {...register('addressLine2')} autoComplete="address-line2" />
            </FormField>
            <FormField label="City" error={errors.city?.message} required>
              <Input {...register('city')} autoComplete="address-level2" />
            </FormField>
            <FormField label="State" error={errors.state?.message} required>
              <Input {...register('state')} autoComplete="address-level1" />
            </FormField>
            <FormField label="PIN code" error={errors.pinCode?.message} required>
              <Input {...register('pinCode')} autoComplete="postal-code" inputMode="numeric" />
            </FormField>
            <FormField label="Country" error={errors.country?.message} optional>
              <Input {...register('country')} autoComplete="country-name" />
            </FormField>
            <FormField label="Time zone" error={errors.timeZone?.message} optional hint="Used for reports and invite windows">
              <Input {...register('timeZone')} placeholder="Asia/Kolkata" />
            </FormField>
          </CardContent>

          {!editing && (
            <>
              <CardHeader className="border-t border-border">
                <div>
                  <CardTitle>Subscription</CardTitle>
                  <CardDescription>Status and plan can be changed later from the society page.</CardDescription>
                </div>
              </CardHeader>
              <CardContent className="grid gap-4 sm:grid-cols-2">
                <FormField label="Plan" error={errors.subscriptionPlan?.message} required>
                  <Select {...register('subscriptionPlan')} options={optionsFrom(SUBSCRIPTION_PLAN_LABELS)} />
                </FormField>
                <FormField label="Valid until" error={errors.subscriptionValidUntil?.message} optional>
                  <Input {...register('subscriptionValidUntil')} type="date" />
                </FormField>
              </CardContent>
            </>
          )}

          <CardFooter className="justify-end">
            <Button variant="outline" onClick={() => navigate(-1)}>
              Cancel
            </Button>
            <Button type="submit" loading={create.isPending || update.isPending}>
              {editing ? 'Save changes' : 'Create society'}
            </Button>
          </CardFooter>
        </Card>
      </form>
    </>
  )
}
