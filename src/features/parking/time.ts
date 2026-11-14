/** Date helpers for parking forms and filters (`datetime-local` inputs work in the browser's local time). */

const pad = (n: number) => String(n).padStart(2, '0')

/** ISO instant → "2026-11-14T18:30" for a datetime-local input. */
export function isoToLocalDateTime(iso: string | null | undefined): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** "2026-11-14T18:30" (local) → ISO instant (UTC). */
export function localDateTimeToIso(value: string): string {
  return new Date(value).toISOString()
}

/** Local datetime-local value `hours` from now, rounded to the minute. */
export function localDateTimeIn(hours: number): string {
  const d = new Date(Date.now() + hours * 3_600_000)
  d.setSeconds(0, 0)
  return isoToLocalDateTime(d.toISOString())
}

/** [from, to) instants for an inclusive local date range ("2026-11-01" … "2026-11-07"). */
export function localDateRangeToInstants(from: string, to: string): { from: string; to: string } {
  const [fy, fm, fd] = from.split('-').map(Number)
  const [ty, tm, td] = to.split('-').map(Number)
  return { from: new Date(fy, fm - 1, fd).toISOString(), to: new Date(ty, tm - 1, td + 1).toISOString() }
}

/** True when an ISO instant lies in the past. */
export function isPast(iso: string | null | undefined, now = Date.now()) {
  return !!iso && Date.parse(iso) < now
}
