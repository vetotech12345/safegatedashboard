const LOCALE = 'en-IN'

const dateFmt = new Intl.DateTimeFormat(LOCALE, { day: '2-digit', month: 'short', year: 'numeric' })
const dateTimeFmt = new Intl.DateTimeFormat(LOCALE, {
  day: '2-digit',
  month: 'short',
  hour: 'numeric',
  minute: '2-digit',
})
const timeFmt = new Intl.DateTimeFormat(LOCALE, { hour: 'numeric', minute: '2-digit' })
const shortDayFmt = new Intl.DateTimeFormat(LOCALE, { day: '2-digit', month: 'short' })
const monthFmt = new Intl.DateTimeFormat(LOCALE, { month: 'short', year: '2-digit' })
const numberFmt = new Intl.NumberFormat(LOCALE)
const relFmt = new Intl.RelativeTimeFormat('en', { numeric: 'auto' })

function toDate(value: string | number | Date | null | undefined): Date | null {
  if (value === null || value === undefined || value === '') return null
  const d = value instanceof Date ? value : new Date(value)
  return Number.isNaN(d.getTime()) ? null : d
}

/** "04 Nov 2026". LocalDate strings (YYYY-MM-DD) are read as local calendar dates. */
export function formatDate(value: string | Date | null | undefined, fallback = '—'): string {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [y, m, d] = value.split('-').map(Number)
    return dateFmt.format(new Date(y, m - 1, d))
  }
  const d = toDate(value)
  return d ? dateFmt.format(d) : fallback
}

/** "04 Nov, 12:31 pm" */
export function formatDateTime(value: string | Date | null | undefined, fallback = '—'): string {
  const d = toDate(value)
  return d ? dateTimeFmt.format(d) : fallback
}

export function formatTime(value: string | Date | null | undefined, fallback = '—'): string {
  const d = toDate(value)
  return d ? timeFmt.format(d) : fallback
}

/** "04 Nov" from a LocalDate, for chart axes. */
export function formatShortDay(value: string): string {
  const [y, m, d] = value.split('-').map(Number)
  return shortDayFmt.format(new Date(y, m - 1, d))
}

export function formatMonth(value: Date): string {
  return monthFmt.format(value)
}

export function formatNumber(value: number | null | undefined, fallback = '—'): string {
  return value === null || value === undefined || Number.isNaN(value) ? fallback : numberFmt.format(value)
}

export function formatPercent(part: number, whole: number): string {
  if (!whole) return '0%'
  return `${Math.round((part / whole) * 100)}%`
}

/** "5 minutes ago", "in 2 hours", "yesterday". */
export function formatRelative(value: string | Date | null | undefined, now = Date.now()): string {
  const d = toDate(value)
  if (!d) return '—'
  const diffSec = Math.round((d.getTime() - now) / 1000)
  const abs = Math.abs(diffSec)
  if (abs < 45) return 'just now'
  if (abs < 3600) return relFmt.format(Math.round(diffSec / 60), 'minute')
  if (abs < 86_400) return relFmt.format(Math.round(diffSec / 3600), 'hour')
  if (abs < 86_400 * 7) return relFmt.format(Math.round(diffSec / 86_400), 'day')
  return formatDate(d)
}

/** "1 h 20 min" between two instants (or until now). */
export function formatDuration(from: string | null | undefined, to?: string | null): string {
  const start = toDate(from)
  if (!start) return '—'
  const end = toDate(to) ?? new Date()
  const minutes = Math.max(0, Math.round((end.getTime() - start.getTime()) / 60_000))
  if (minutes < 60) return `${minutes} min`
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  if (hours < 48) return rest ? `${hours} h ${rest} min` : `${hours} h`
  return `${Math.round(hours / 24)} days`
}

/** Shift times arrive as "08:00" or "08:00:00". */
export function formatLocalTime(value: string | null | undefined): string {
  if (!value) return '—'
  const [h, m] = value.split(':').map(Number)
  const d = new Date()
  d.setHours(h, m || 0, 0, 0)
  return timeFmt.format(d)
}

/** "98•••••210" — personal numbers are masked in lists and shown in full only on detail pages. */
export function maskMobile(mobile: string | null | undefined): string {
  if (!mobile) return '—'
  const digits = mobile.replace(/\D/g, '')
  if (digits.length < 6) return '•'.repeat(digits.length)
  return `${digits.slice(0, 2)}${'•'.repeat(digits.length - 5)}${digits.slice(-3)}`
}

/** "+91 98765 43210" */
export function formatMobile(mobile: string | null | undefined, countryCode = '+91'): string {
  if (!mobile) return '—'
  const digits = mobile.replace(/\D/g, '')
  if (digits.length === 10) return `${countryCode} ${digits.slice(0, 5)} ${digits.slice(5)}`
  return `${countryCode} ${digits}`
}

export function initials(name: string | null | undefined): string {
  if (!name?.trim()) return '?'
  const parts = name.trim().split(/\s+/)
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase()
}

/** "IN_PROGRESS" -> "In progress" (fallback when no explicit label exists). */
export function humanize(value: string | null | undefined): string {
  if (!value) return '—'
  const s = value.replace(/_/g, ' ').toLowerCase()
  return s.charAt(0).toUpperCase() + s.slice(1)
}

/** Local calendar date as YYYY-MM-DD (for report ranges and date inputs). */
export function toLocalDateString(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function daysAgo(n: number, from = new Date()): Date {
  const d = new Date(from)
  d.setDate(d.getDate() - n)
  return d
}

/** Start of the local day as an ISO instant (for `from=` filters). */
export function startOfTodayIso(): string {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  return d.toISOString()
}

/** A YYYY-MM-DD date input value to the ISO instant at local midnight. */
export function localDateToIso(value: string): string {
  const [y, m, d] = value.split('-').map(Number)
  return new Date(y, m - 1, d).toISOString()
}
