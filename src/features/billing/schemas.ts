import { z } from 'zod'
import { isAmount, toPaise } from '@/utils/money'
import type { PaymentMode, RateConfigRequest } from './types'

const amountText = (label: string) => z.string().trim().min(1, `Enter the ${label}`).refine(isAmount, 'Use a number with up to 2 decimals, e.g. 500 or 3.25')

/** Rate configuration form (docs/contracts/billing.md § Rate configuration). */
export const rateConfigSchema = z
  .object({
    components: z
      .array(
        z.object({
          code: z.string().trim().regex(/^[A-Z0-9_]{2,12}$/, '2–12 capital letters, digits or _'),
          name: z.string().trim().min(2, 'At least 2 characters').max(40, 'At most 40 characters'),
          basis: z.enum(['PER_FLAT', 'PER_SQFT']),
          rate: amountText('rate'),
        }),
      )
      .min(1, 'Add at least one charge')
      .max(10, 'At most 10 charges'),
    dueDay: z.string().regex(/^\d+$/, 'Enter a day').refine((v) => Number(v) >= 1 && Number(v) <= 28, 'Choose a day from 1 to 28'),
  })
  .superRefine((v, ctx) => {
    const seen = new Set<string>()
    v.components.forEach((c, i) => {
      if (seen.has(c.code)) ctx.addIssue({ code: 'custom', message: 'Codes must be unique', path: ['components', i, 'code'] })
      seen.add(c.code)
    })
  })
export type RateConfigForm = z.input<typeof rateConfigSchema>

export const toRateConfigRequest = (v: RateConfigForm): RateConfigRequest => ({
  components: v.components.map((c) => ({ code: c.code.trim(), name: c.name.trim(), basis: c.basis, rate: c.rate.trim() })),
  dueDay: Number(v.dueDay),
})

/** Payment form. `balancePaise` caps the amount; the comparison is done in integer paise. */
export function paymentSchema(balancePaise: number, today: string) {
  return z
    .object({
      amount: amountText('amount').refine((v) => !isAmount(v) || toPaise(v) > 0, 'Must be more than zero'),
      mode: z.enum(['CASH', 'UPI', 'BANK_TRANSFER', 'CHEQUE', 'CARD']),
      reference: z.string().trim().max(60, 'At most 60 characters'),
      paidOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose a date').refine((d) => d <= today, 'Cannot be in the future'),
    })
    .refine((v) => !isAmount(v.amount) || toPaise(v.amount) <= balancePaise, { message: 'More than the balance', path: ['amount'] })
    .refine((v) => v.mode === 'CASH' || v.reference.trim().length > 0, { message: 'Enter the transaction or cheque reference', path: ['reference'] })
}
export type PaymentForm = { amount: string; mode: PaymentMode; reference: string; paidOn: string }
