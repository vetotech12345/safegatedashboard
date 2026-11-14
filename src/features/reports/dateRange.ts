import { daysAgo, toLocalDateString } from '@/utils/format'

export interface DateRange {
  from: string
  to: string
}

export const RANGE_PRESETS = [
  { value: '7', label: 'Last 7 days' },
  { value: '30', label: 'Last 30 days' },
  { value: '90', label: 'Last 90 days' },
  { value: 'month', label: 'This month' },
  { value: 'custom', label: 'Custom range' },
]

export function rangeForPreset(preset: string): DateRange {
  const today = new Date()
  if (preset === 'month') return { from: toLocalDateString(new Date(today.getFullYear(), today.getMonth(), 1)), to: toLocalDateString(today) }
  const days = Number(preset) || 7
  return { from: toLocalDateString(daysAgo(days - 1)), to: toLocalDateString(today) }
}

/** Reads the range from list filters (?range=30 or ?range=custom&from=…&to=…). */
export function useRangeFromFilters(filters: Record<string, string>): { preset: string; range: DateRange } {
  const preset = filters.range ?? '7'
  if (preset === 'custom' && filters.from && filters.to) return { preset, range: { from: filters.from, to: filters.to } }
  return { preset: preset === 'custom' ? '7' : preset, range: rangeForPreset(preset === 'custom' ? '7' : preset) }
}
