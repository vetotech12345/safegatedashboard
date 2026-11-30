import type { Period } from './types'

const monthFmt = new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric' })

/** The local month of a date, "2026-11". */
export function periodOf(date: Date): Period {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

/** "2026-11" + 2 → "2027-01" */
export function addMonths(period: Period, months: number): Period {
  const [y, m] = period.split('-').map(Number)
  return periodOf(new Date(y, m - 1 + months, 1))
}

/** "2026-11" → "November 2026" */
export function formatPeriod(period: Period): string {
  const [y, m] = period.split('-').map(Number)
  return monthFmt.format(new Date(y, m - 1, 1))
}

export const isPeriod = (value: string | undefined): value is Period => !!value && /^\d{4}-(0[1-9]|1[0-2])$/.test(value)
