import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'
import { InlineAlert } from '@/components/feedback/States'
import { FormField } from '@/components/forms/FormField'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/dialog'
import { Input, Label, Select } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Checkbox } from '@/components/ui/switch'
import { useResetOnOpen } from '@/hooks/useResetOnOpen'
import { cn } from '@/utils/cn'
import { formatDateTime } from '@/utils/format'
import { useConfirmPayment, useParkingSettings, useQuote, useRecordManualPayment } from '../hooks'
import { PAYMENT_METHOD_LABELS } from '../labels'
import { formatMinutes } from '../money'
import { manualPaymentSchema, orNull, type ManualPaymentForm } from '../schemas'
import { MANUAL_PAYMENT_METHODS, type Payment, type PaymentMethod, type Quote } from '../types'
import { applyErrorsInline } from './formErrors'
import { MoneyText, Plate } from './ParkingBits'

/** Server fee breakdown (quote lines, subtotal, tax, already paid, total due now). */
export function QuoteBreakdown({ quote, className, totalLabel = 'Total due now' }: { quote: Quote; className?: string; totalLabel?: string }) {
  return (
    <div className={cn('rounded-lg border border-border', className)}>
      <table className="w-full text-sm">
        <caption className="sr-only">Fee breakdown computed by the server</caption>
        <tbody className="divide-y divide-border">
          {quote.lines.map((line, i) => (
            <tr key={i}>
              <td className="px-3 py-2 text-foreground">{line.label}</td>
              <td className="px-3 py-2 text-right"><MoneyText value={line.amount} /></td>
            </tr>
          ))}
          <tr>
            <td className="px-3 py-2 text-muted-foreground">Subtotal</td>
            <td className="px-3 py-2 text-right"><MoneyText value={quote.subtotal} /></td>
          </tr>
          <tr>
            <td className="px-3 py-2 text-muted-foreground">{quote.taxLabel ?? 'Tax'}</td>
            <td className="px-3 py-2 text-right"><MoneyText value={quote.tax} /></td>
          </tr>
          {Number(quote.alreadyPaid.amount) > 0 && (
            <tr>
              <td className="px-3 py-2 text-muted-foreground">Already paid</td>
              <td className="px-3 py-2 text-right">− <MoneyText value={quote.alreadyPaid} /></td>
            </tr>
          )}
          <tr className="bg-surface-muted/60">
            <td className="px-3 py-2 font-semibold text-heading">{totalLabel}</td>
            <td className="px-3 py-2 text-right font-semibold text-heading"><MoneyText value={quote.total} /></td>
          </tr>
        </tbody>
      </table>
      <p className="border-t border-border px-3 py-2 text-xs text-muted-foreground">
        Computed by the server{quote.rate ? ` with rate ${quote.rate.code}` : ''} · {formatMinutes(quote.billableMinutes)} billable · valid until {formatDateTime(quote.expiresAt)}
      </p>
    </div>
  )
}

export interface PaymentTarget {
  sessionId?: string
  permitId?: string
  vehicleNumber: string
  label: string
}

function useMethodOptions() {
  const settings = useParkingSettings()
  const accepted = settings.data?.acceptedPaymentMethods.filter((m) => MANUAL_PAYMENT_METHODS.includes(m)) ?? MANUAL_PAYMENT_METHODS
  return accepted.map((m) => ({ value: m, label: PAYMENT_METHOD_LABELS[m] }))
}

/**
 * Records a payment received by the society office. No amount is sent: the server records its own outstanding
 * amount (the breakdown shown here is the server's quote). Unconfirmed = PENDING, e.g. a bank transfer to reconcile.
 */
export function ManualPaymentDialog({ target, onOpenChange, onRecorded }: { target: PaymentTarget | null; onOpenChange: (open: boolean) => void; onRecorded?: (payment: Payment) => void }) {
  const mutation = useRecordManualPayment()
  const quote = useQuote()
  const methods = useMethodOptions()
  const sessionId = target?.sessionId
  const [alert, setAlert] = useResetOnOpen<string | null>(!!target, null, [target, sessionId])
  const form = useForm<ManualPaymentForm>({ resolver: zodResolver(manualPaymentSchema), defaultValues: { method: 'CASH', reference: '', payerName: '', notes: '', confirm: true } })
  const quoteMutate = quote.mutate
  const quoteReset = quote.reset
  useEffect(() => {
    if (!target) return
    form.reset({ method: 'CASH', reference: '', payerName: '', notes: '', confirm: true })
    quoteReset()
    if (sessionId) quoteMutate({ sessionId })
  }, [target, sessionId, form, quoteMutate, quoteReset])
  const method = useWatch({ control: form.control, name: 'method' })
  const confirm = useWatch({ control: form.control, name: 'confirm' })
  const errors = form.formState.errors
  const nothingDue = !!quote.data && Number(quote.data.total.amount) === 0

  const submit = form.handleSubmit((v) => {
    if (!target) return
    mutation.mutate(
      { sessionId: target.sessionId ?? null, permitId: target.permitId ?? null, method: v.method as PaymentMethod, reference: orNull(v.reference), payerName: orNull(v.payerName), notes: orNull(v.notes), confirm: v.confirm },
      {
        onSuccess: (p) => {
          toast.success(p.status === 'PAID' ? 'Payment confirmed' : 'Payment recorded as pending', { description: p.receipt ? `Receipt ${p.receipt.receiptNumber}` : 'Confirm it once the money has arrived.' })
          onOpenChange(false)
          onRecorded?.(p)
        },
        onError: (e) => applyErrorsInline(e, form.setError, ['method', 'reference', 'payerName', 'notes'], setAlert),
      },
    )
  })

  return (
    <Dialog open={!!target} onOpenChange={onOpenChange}>
      {target && (
        <DialogContent title="Record office payment" description={<>{target.label} · <Plate number={target.vehicleNumber} /></>} size="md">
          <form onSubmit={submit} noValidate className="space-y-4">
            {alert && <InlineAlert tone="danger" title="The server refused the payment">{alert}</InlineAlert>}
            {target.sessionId ? (
              quote.isPending ? (
                <Skeleton className="h-32 w-full rounded-lg" />
              ) : quote.error ? (
                <InlineAlert tone="warning" title="No charge to collect">{quote.error.message}</InlineAlert>
              ) : quote.data ? (
                <QuoteBreakdown quote={quote.data} />
              ) : null
            ) : (
              <InlineAlert tone="info">The server records the permit's outstanding amount. If the permit already has a pending payment, confirm that payment instead.</InlineAlert>
            )}
            {nothingDue && <InlineAlert tone="success">Nothing is outstanding for this session.</InlineAlert>}
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Payment method" error={errors.method?.message} required hint="Online payments are not available (no provider).">
                <Select {...form.register('method')} options={methods} />
              </FormField>
              <FormField label="Reference" error={errors.reference?.message} optional={method === 'CASH'} hint={method === 'CASH' ? undefined : 'UPI / bank transaction id'}>
                <Input {...form.register('reference')} maxLength={100} />
              </FormField>
              <FormField label="Paid by" error={errors.payerName?.message} optional>
                <Input {...form.register('payerName')} maxLength={80} />
              </FormField>
              <FormField label="Notes" error={errors.notes?.message} optional>
                <Input {...form.register('notes')} maxLength={200} />
              </FormField>
            </div>
            <div className="flex items-start gap-2">
              <Controller control={form.control} name="confirm" render={({ field }) => <Checkbox id="confirm-now" className="mt-0.5" checked={field.value} onCheckedChange={(c) => field.onChange(c === true)} />} />
              <Label htmlFor="confirm-now" className="font-normal">
                The money has been received — confirm now and issue the receipt
                <span className="block text-xs text-muted-foreground">Leave unticked for a transfer that still has to be reconciled (recorded as pending, not counted as revenue).</span>
              </Label>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => onOpenChange(false)} disabled={mutation.isPending}>Cancel</Button>
              <Button type="submit" loading={mutation.isPending} disabled={nothingDue || (!!target.sessionId && !!quote.error)}>
                {confirm ? 'Record and confirm' : 'Record as pending'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      )}
    </Dialog>
  )
}

/** PENDING → PAID with the method and reference; the server then issues the receipt. */
export function ConfirmPaymentDialog({ payment, onOpenChange }: { payment: Payment | null; onOpenChange: (open: boolean) => void }) {
  const mutation = useConfirmPayment()
  const methods = useMethodOptions()
  const [method, setMethod] = useState<string>('')
  const [reference, setReference] = useState('')
  const [lastId, setLastId] = useState<string | null>(null)
  if (payment && payment.id !== lastId) {
    setLastId(payment.id)
    setMethod(payment.method && MANUAL_PAYMENT_METHODS.includes(payment.method) ? payment.method : 'BANK_TRANSFER')
    setReference(payment.reference ?? '')
  }
  if (!payment && lastId) setLastId(null)
  return (
    <Dialog open={!!payment} onOpenChange={onOpenChange}>
      {payment && (
        <DialogContent title="Confirm payment" description={<>Mark the pending payment of <MoneyText value={payment.amount} className="font-semibold text-heading" /> as received. A receipt is issued by the server.</>} size="sm">
          <form
            onSubmit={(e) => {
              e.preventDefault()
              mutation.mutate(
                { id: payment.id, body: { method: method as PaymentMethod, reference: reference.trim() || null } },
                { onSuccess: (p) => { toast.success('Payment confirmed', { description: p.receipt ? `Receipt ${p.receipt.receiptNumber}` : undefined }); onOpenChange(false) }, onError: (err) => toast.error(err.message) },
              )
            }}
            className="space-y-4"
          >
            <FormField label="Received via" required>
              <Select value={method} onChange={(e) => setMethod(e.target.value)} options={methods} />
            </FormField>
            <FormField label="Reference" optional>
              <Input value={reference} onChange={(e) => setReference(e.target.value)} maxLength={100} />
            </FormField>
            <DialogFooter>
              <Button variant="outline" onClick={() => onOpenChange(false)} disabled={mutation.isPending}>Cancel</Button>
              <Button type="submit" variant="success" loading={mutation.isPending} disabled={!method}>Confirm payment</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      )}
    </Dialog>
  )
}
