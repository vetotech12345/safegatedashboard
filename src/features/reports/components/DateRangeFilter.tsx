import { Input, Select } from '@/components/ui/input'
import { useToday } from '@/hooks/useToday'
import { RANGE_PRESETS, rangeForPreset, type DateRange } from '../dateRange'

/** Date range with presets first (backend report ranges are inclusive local dates). */
export function DateRangeFilter({ preset, range, onChange }: { preset: string; range: DateRange; onChange: (preset: string, range: DateRange) => void }) {
  const today = useToday()
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Select
        aria-label="Date range"
        className="w-full sm:w-44"
        value={preset}
        onChange={(e) => onChange(e.target.value, e.target.value === 'custom' ? range : rangeForPreset(e.target.value))}
        options={RANGE_PRESETS}
      />
      {preset === 'custom' && (
        <>
          <Input type="date" aria-label="From" className="w-full sm:w-40" value={range.from} max={range.to} onChange={(e) => e.target.value && onChange('custom', { ...range, from: e.target.value })} />
          <span className="text-sm text-muted-foreground">to</span>
          <Input type="date" aria-label="To" className="w-full sm:w-40" value={range.to} min={range.from} max={today} onChange={(e) => e.target.value && onChange('custom', { ...range, to: e.target.value })} />
        </>
      )}
    </div>
  )
}
