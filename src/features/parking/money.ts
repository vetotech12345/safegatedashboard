// Money display lives in utils/money.ts (shared); re-exported here so parking imports keep working.
export { formatAmount, formatMoney, isZero } from '@/utils/money'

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
