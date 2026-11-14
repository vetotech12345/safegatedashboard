import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import { ArrowLeft, ShieldCheck } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, Navigate, useLocation, useNavigate } from 'react-router'
import { FormField } from '@/components/forms/FormField'
import { InlineAlert } from '@/components/feedback/States'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { toApiError } from '@/services/apiError'
import { authService } from '@/services/authService'
import { formatMobile } from '@/utils/format'
import { AuthLayout } from '../components/AuthLayout'
import { otpSchema, type OtpForm } from '../schemas'
import { completeSignIn, homePathFor, NotAnAdminError } from '../session'
import type { OtpChallenge } from '../types'

interface VerifyState {
  mobile: string
  challenge: OtpChallenge
  from?: string
}

/** Counts down from `seconds`; restarts whenever `restartKey` changes (each new code). */
function useCountdown(seconds: number, restartKey: unknown) {
  const [elapsed, setElapsed] = useState(0)
  const [key, setKey] = useState(restartKey)
  if (key !== restartKey) {
    setKey(restartKey)
    setElapsed(0)
  }
  const left = Math.max(0, seconds - elapsed)
  const done = left <= 0
  useEffect(() => {
    if (done) return
    const id = setInterval(() => setElapsed((e) => e + 1), 1000)
    return () => clearInterval(id)
  }, [done, restartKey])
  return left
}

export function VerifyOtpPage() {
  useDocumentTitle('Verify code')
  const navigate = useNavigate()
  const location = useLocation()
  const state = location.state as VerifyState | null
  const [challenge, setChallenge] = useState<OtpChallenge | null>(state?.challenge ?? null)
  const resendIn = useCountdown(challenge?.resendAfterSeconds ?? 0, challenge?.requestId)

  const form = useForm<OtpForm>({ resolver: zodResolver(otpSchema), defaultValues: { otp: '' } })

  const verify = useMutation({
    mutationFn: async (otp: string) => {
      const user = await authService.verifyOtp({ mobile: state!.mobile, otp, requestId: challenge!.requestId })
      await completeSignIn(user)
      return user
    },
    onSuccess: (user) => {
      const target = state?.from && state.from !== '/' ? state.from : homePathFor(user)
      navigate(target, { replace: true })
    },
    onError: (error) => {
      if (error instanceof NotAnAdminError) return
      const e = toApiError(error)
      form.setError('otp', { message: e.fieldErrors.otp ?? e.message })
      form.setValue('otp', '')
    },
  })

  const resend = useMutation({
    mutationFn: () => authService.requestOtp(state!.mobile),
    onSuccess: (next) => {
      setChallenge(next)
      form.clearErrors()
      verify.reset()
    },
  })

  if (!state?.mobile || !challenge) return <Navigate to="/login" replace />

  const notAdmin = verify.error instanceof NotAnAdminError
  const resendError = resend.error ? toApiError(resend.error) : null

  return (
    <AuthLayout>
      <Link to="/login" className="mb-6 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-heading">
        <ArrowLeft className="size-4" /> Change number
      </Link>
      <div className="mb-4 flex size-11 items-center justify-center rounded-full bg-primary-soft text-primary">
        <ShieldCheck className="size-5" />
      </div>
      <h1 className="text-2xl font-semibold tracking-tight">Enter verification code</h1>
      <p className="mt-1.5 text-sm text-muted-foreground">
        We sent a 6-digit code to <span className="font-medium text-heading">{formatMobile(state.mobile)}</span>. It
        expires in {Math.round(challenge.expiresInSeconds / 60)} minutes.
      </p>

      {notAdmin ? (
        <div className="mt-6 space-y-4">
          <InlineAlert tone="warning" title="This dashboard is for administrators">
            {(verify.error as Error).message}
          </InlineAlert>
          <Button variant="outline" className="w-full" onClick={() => navigate('/login', { replace: true })}>
            Use a different number
          </Button>
        </div>
      ) : (
        <form
          onSubmit={form.handleSubmit((v) => verify.mutate(v.otp))}
          className="mt-6 space-y-5"
          noValidate
        >
          <FormField label="Verification code" error={form.formState.errors.otp?.message} required>
            <Input
              {...form.register('otp', {
                onChange: (e) => {
                  const digits = String(e.target.value).replace(/\D/g, '').slice(0, 6)
                  form.setValue('otp', digits)
                  if (digits.length === 6 && !verify.isPending) void form.handleSubmit((v) => verify.mutate(v.otp))()
                },
              })}
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              placeholder="••••••"
              className="h-12 text-center font-mono text-xl tracking-[0.6em]"
              autoFocus
            />
          </FormField>
          <Button type="submit" size="lg" className="w-full" loading={verify.isPending}>
            Verify and sign in
          </Button>
          <div className="text-center text-sm text-muted-foreground">
            {resendIn > 0 ? (
              <span>
                Resend code in <span className="tabular font-medium text-heading">{resendIn}s</span>
              </span>
            ) : (
              <Button variant="link" size="sm" onClick={() => resend.mutate()} loading={resend.isPending}>
                Resend code
              </Button>
            )}
            {resend.isSuccess && resendIn > 0 && <p className="mt-1 text-success">A new code has been sent.</p>}
            {resendError && <p className="mt-1 text-danger">{resendError.message}</p>}
          </div>
        </form>
      )}
    </AuthLayout>
  )
}
