// The one currency formatter for the dashboard (parking, amenities, billing). Display only: no arithmetic.
import type { Money } from '@/types/api'

const formatters = new Map<string, Intl.NumberFormat>()

function formatterFor(currency: string) {
  let f = formatters.get(currency)
  if (!f) {
    try {
      f = new Intl.NumberFormat('en-IN', { style: 'currency', currency, minimumFractionDigits: 2, maximumFractionDigits: 2 })
    } catch {
      f = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    }
    formatters.set(currency, f)
  }
  return f
}

/**
 * Formats a server amount ("70.80" + "INR" → "₹70.80"). Display only: the dashboard never adds, taxes or rounds
 * parking charges; every total comes from the backend.
 */
export function formatMoney(money: Money | null | undefined, fallback = '—'): string {
  if (!money || money.amount === null || money.amount === undefined) return fallback
  const value = Number(money.amount)
  if (!Number.isFinite(value)) return `${money.currency} ${money.amount}`
  return formatterFor(money.currency || 'INR').format(value)
}

/** True when a server amount is exactly zero (e.g. nothing outstanding). Comparison only, no arithmetic. */
export function isZero(money: Money | null | undefined): boolean {
  return !money || Number(money.amount) === 0
}

/** Formats a bare decimal string the user typed (preview in forms), using the society currency. */
export function formatAmount(amount: string | number | null | undefined, currency = 'INR', fallback = '—'): string {
  if (amount === null || amount === undefined || amount === '') return fallback
  return formatMoney({ amount: String(amount), currency }, fallback)
}

// ---------------------------------------------------------------- integer paise (exact client-side arithmetic)
// Amounts arrive as decimal strings ("2500.00"). Anything the dashboard adds, subtracts or compares is converted to
// integer paise first, never to a float: "0.10" + "0.20" must be exactly "0.30".

const AMOUNT_RE = /^(-)?(\d+)(?:\.(\d{1,2}))?$/

/** "1234.5" → 123450, "-3.07" → -307. Exact (string parsing, no parseFloat). Throws on anything else. */
export function toPaise(amount: string): number {
  const m = AMOUNT_RE.exec(amount.trim())
  if (!m) throw new Error(`Not a money amount: "${amount}"`)
  const paise = Number(m[2]) * 100 + Number((m[3] ?? '').padEnd(2, '0'))
  if (!Number.isSafeInteger(paise)) throw new Error(`Amount too large: "${amount}"`)
  return m[1] ? -paise : paise
}

/** 123450 → "1234.50" (the API's decimal-string form). */
export function fromPaise(paise: number): string {
  if (!Number.isSafeInteger(paise)) throw new Error(`Paise must be a whole number: ${paise}`)
  const abs = Math.abs(paise)
  return `${paise < 0 ? '-' : ''}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`
}

/** True when the text is a valid non-negative amount with at most 2 decimals ("2500", "2500.5"). */
export const isAmount = (text: string) => /^\d{1,10}(\.\d{1,2})?$/.test(text.trim())

export const moneyFromPaise = (paise: number, currency = 'INR'): Money => ({ amount: fromPaise(paise), currency })

/** Formats integer paise with the shared formatter. */
export const formatPaise = (paise: number, currency = 'INR') => formatMoney(moneyFromPaise(paise, currency))

/** Exact sum of server amounts, in paise. */
export const sumPaise = (values: (Money | null | undefined)[]) => values.reduce((sum, m) => sum + (m ? toPaise(m.amount) : 0), 0)
