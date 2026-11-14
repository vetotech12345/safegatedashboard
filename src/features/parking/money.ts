import type { Money } from './types'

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

/** Minutes → "2 h 5 min" (durations given by the server, e.g. billableMinutes). */
export function formatMinutes(minutes: number | null | undefined): string {
  if (minutes === null || minutes === undefined) return '—'
  if (minutes < 60) return `${minutes} min`
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  if (h < 48) return m ? `${h} h ${m} min` : `${h} h`
  const d = Math.floor(h / 24)
  const rh = h % 24
  return rh ? `${d} d ${rh} h` : `${d} days`
}
