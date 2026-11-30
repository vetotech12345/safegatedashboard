import type { DayOfWeek } from './types'

/** Order used everywhere (Monday first, like the Indian work week). */
export const DAYS: DayOfWeek[] = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY']

export const SLOT_LENGTHS = [15, 30, 45, 60, 90, 120, 180, 240] as const

/** "09:30" → 570 */
export function minutesOf(time: string): number {
  const [h, m] = time.split(':').map(Number)
  return h * 60 + (m || 0)
}

/** 570 → "09:30" */
export function timeOf(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
}

/** Slots from opening to closing; a slot that would run past closing time is not offered (contract § Concepts). */
export function slotTimes(openTime: string, closeTime: string, slotMinutes: number): { startTime: string; endTime: string }[] {
  const slots: { startTime: string; endTime: string }[] = []
  const close = minutesOf(closeTime)
  for (let start = minutesOf(openTime); start + slotMinutes <= close; start += slotMinutes) {
    slots.push({ startTime: timeOf(start), endTime: timeOf(start + slotMinutes) })
  }
  return slots
}

/** Weekday of a local date "YYYY-MM-DD". */
export function dayOfWeek(date: string): DayOfWeek {
  const [y, m, d] = date.split('-').map(Number)
  return DAYS[(new Date(y, m - 1, d).getDay() + 6) % 7]
}

/** "Every day", "Mon–Sat", "Tue, Thu, Sat". */
export function describeDays(days: DayOfWeek[]): string {
  const set = new Set(days)
  const ordered = DAYS.filter((d) => set.has(d))
  if (ordered.length === 7) return 'Every day'
  const short = (d: DayOfWeek) => d.charAt(0) + d.slice(1, 3).toLowerCase()
  const first = DAYS.indexOf(ordered[0])
  const contiguous = ordered.length > 2 && ordered.every((d, i) => DAYS.indexOf(d) === first + i)
  return contiguous ? `${short(ordered[0])}–${short(ordered[ordered.length - 1])}` : ordered.map(short).join(', ')
}

/** "2 h", "45 min", "1 h 30 min" */
export function describeSlotLength(minutes: number): string {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  if (!h) return `${m} min`
  return m ? `${h} h ${m} min` : `${h} h`
}
