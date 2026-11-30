import { zodResolver } from '@hookform/resolvers/zod'
import { useMemo } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'
import { FormField } from '@/components/forms/FormField'
import { applyServerErrors } from '@/components/forms/serverErrors'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/dialog'
import { Input, Select } from '@/components/ui/input'
import { useToday } from '@/hooks/useToday'
import { optionsFrom } from '@/types/labels'
import { formatMoney, formatPaise, isAmount, toPaise } from '@/utils/money'
import { useRecordPayment } from '../hooks'
import { PAYMENT_MODE_LABELS } from '../labels'
import { formatPeriod } from '../period'
import { paymentSchema, type PaymentForm } from '../schemas'
import type { Bill } from '../types'

/** Record a full or partial payment against one bill. */
export function PaymentDialog({ bill, onOpenChange }: { bill: Bill | null; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={!!bill} onOpenChange={onOpenChange}>
      {/* Keyed by bill: every opening starts with that bill's balance and today's date. */}
      {bill && <PaymentFormContent key={bill.id} bill={bill} onDone={() => onOpenChange(false)} />}
    </Dialog>
  )
}

function PaymentFormContent({ bill, onDone }: { bill: Bill; onDone: () => void }) {
  const today = useToday()
  const balancePaise = toPaise(bill.balance.amount)
  const schema = useMemo(() => paymentSchema(balancePaise, today), [balancePaise, today])
  const record = useRecordPayment()
  const form = useForm<PaymentForm>({ resolver: zodResolver(schema), defaultValues: { amount: bill.balance.amount, mode: 'CASH', reference: '', paidOn: today } })
  const errors = form.formState.errors
  const [amount, mode] = useWatch({ control: form.control, name: ['amount', 'mode'] })
  const after = isAmount(amount ?? '') ? balancePaise - toPaise(amount) : null

  const submit = form.handleSubmit((v) =>
    record.mutate(
      { id: bill.id, body: { amount: v.amount.trim(), mode: v.mode, reference: v.reference.trim() || null, paidOn: v.paidOn } },
      {
        onSuccess: (updated) => {
          toast.success(updated.status === 'PAID' ? `${bill.number} is fully paid` : `Payment recorded · ${formatMoney(updated.balance)} still due`)
          onDone()
        },
        onError: (e) => applyServerErrors(e, form.setError, ['amount', 'mode', 'reference', 'paidOn']),
      },
    ),
  )

  return (
    <DialogContent title={`Record payment · ${bill.flat.label}`} description={`${bill.number} for ${formatPeriod(bill.period)}. Balance ${formatMoney(bill.balance)} of ${formatMoney(bill.total)}.`}>
      <form onSubmit={submit} noValidate className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Amount (₹)" error={errors.amount?.message} required hint="Less than the balance records a partial payment.">
            <Input {...form.register('amount')} inputMode="decimal" />
          </FormField>
          <FormField label="Paid on" error={errors.paidOn?.message} required>
            <Input type="date" max={today} {...form.register('paidOn')} />
          </FormField>
          <FormField label="Mode" error={errors.mode?.message} required>
            <Select {...form.register('mode')} options={optionsFrom(PAYMENT_MODE_LABELS)} />
          </FormField>
          <FormField label="Reference" error={errors.reference?.message} required={mode !== 'CASH'} optional={mode === 'CASH'} hint="UPI / bank transaction id or cheque number">
            <Input {...form.register('reference')} />
          </FormField>
        </div>
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {after === null ? ' ' : after < 0 ? 'More than the balance.' : after === 0 ? 'This pays the bill in full.' : `Still due after this payment: ${formatPaise(after)}`}
        </p>
        <DialogFooter>
          <Button variant="outline" onClick={onDone}>Cancel</Button>
          <Button type="submit" loading={record.isPending}>Record payment</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  )
}
