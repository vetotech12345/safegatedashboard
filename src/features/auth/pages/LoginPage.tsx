import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import { ArrowRight, Phone } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { useLocation, useNavigate } from 'react-router'
import { FormField } from '@/components/forms/FormField'
import { InlineAlert } from '@/components/feedback/States'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { env } from '@/config/env'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { toApiError } from '@/services/apiError'
import { authService } from '@/services/authService'
import { AuthLayout } from '../components/AuthLayout'
import { DemoAccounts } from '../components/DemoAccounts'
import { loginSchema, normalizeMobile, type LoginForm } from '../schemas'

export interface LoginLocationState {
  from?: string
  notice?: string
}

export function LoginPage() {
  useDocumentTitle('Sign in')
  const navigate = useNavigate()
  const location = useLocation()
  const state = (location.state ?? {}) as LoginLocationState

  const form = useForm<LoginForm>({ resolver: zodResolver(loginSchema), defaultValues: { mobile: '' } })

  const requestOtp = useMutation({
    mutationFn: (mobile: string) => authService.requestOtp(mobile),
    onSuccess: (challenge, mobile) => {
      navigate('/verify-otp', { state: { mobile, challenge, from: state.from } })
    },
    onError: (error) => {
      const e = toApiError(error)
      if (e.fieldErrors.mobile) form.setError('mobile', { message: e.fieldErrors.mobile })
    },
  })

  const submit = form.handleSubmit((values) => requestOtp.mutate(normalizeMobile(values.mobile)))
  const error = requestOtp.error ? toApiError(requestOtp.error) : null

  return (
    <AuthLayout>
      <h1 className="text-2xl font-semibold tracking-tight">Sign in</h1>
      <p className="mt-1.5 text-sm text-muted-foreground">
        Enter your registered mobile number. We'll send you a one-time code.
      </p>

      {state.notice && (
        <InlineAlert tone="warning" className="mt-6">
          {state.notice}
        </InlineAlert>
      )}
      {error && !error.fieldErrors.mobile && (
        <InlineAlert tone="danger" className="mt-6" title={error.code === 'USER_NOT_REGISTERED' ? 'Number not registered' : undefined}>
          {error.message}
          {error.retryAfterSeconds ? ` Try again in ${error.retryAfterSeconds} seconds.` : ''}
        </InlineAlert>
      )}

      <form onSubmit={submit} className="mt-6 space-y-5" noValidate>
        <FormField label="Mobile number" error={form.formState.errors.mobile?.message} required>
          <Input
            {...form.register('mobile')}
            startAdornment={<><Phone className="size-3.5" /> +91</>}
            type="tel"
            inputMode="numeric"
            autoComplete="tel-national"
            placeholder="98765 43210"
            className="h-11 pl-[4.75rem] text-base"
            autoFocus
          />
        </FormField>
        <Button type="submit" size="lg" className="w-full" loading={requestOtp.isPending}>
          Send code <ArrowRight />
        </Button>
      </form>

      <p className="mt-6 text-xs leading-relaxed text-muted-foreground">
        Only society administrators and platform administrators can sign in here. Residents and security guards use the
        MyGateApp mobile app.
      </p>

      {/* Compile-time guard so production builds drop the demo list entirely. */}
      {import.meta.env.MODE !== 'production' && env.useMock && env.showDemoAccounts && (
        <DemoAccounts onPick={(mobile) => form.setValue('mobile', mobile, { shouldValidate: true })} />
      )}
    </AuthLayout>
  )
}
