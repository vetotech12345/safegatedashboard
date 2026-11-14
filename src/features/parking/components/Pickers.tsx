import { Check, ChevronsUpDown } from 'lucide-react'
import { Popover } from 'radix-ui'
import { forwardRef, useMemo, useState } from 'react'
import { Input } from '@/components/ui/input'
import { useDebounce } from '@/hooks/useDebounce'
import { cn } from '@/utils/cn'
import { useVehicles } from '../hooks'
import { PARKING_USAGE_LABELS, VEHICLE_CATEGORY_LABELS } from '../labels'
import { formatPlate } from '../display'
import type { ParkingSlot, ParkingUsage, Vehicle, VehicleCategory, VehicleType } from '../types'

const triggerCls =
  'flex h-9 w-full items-center gap-2 rounded-md border border-input bg-surface px-3 text-left text-sm shadow-xs focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/25 aria-invalid:border-danger disabled:opacity-60'

interface VehiclePickerProps {
  value: Vehicle | null
  onChange: (vehicle: Vehicle | null) => void
  /** Restrict to one flat's vehicles. */
  flatId?: string
  category?: VehicleCategory
  disabled?: boolean
  id?: string
  'aria-invalid'?: boolean
  'aria-describedby'?: string
  placeholder?: string
}

/** Searchable picker over APPROVED, active vehicles (GET /vehicles?status=APPROVED&active=true). */
export const VehiclePicker = forwardRef<HTMLButtonElement, VehiclePickerProps>(function VehiclePicker(
  { value, onChange, flatId, category, disabled, placeholder = 'Choose an approved vehicle', ...aria },
  ref,
) {
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')
  const q = useDebounce(search.trim(), 300)
  const vehicles = useVehicles({ q: q || undefined, status: 'APPROVED', active: true, flatId, category, size: 20, sort: 'registrationNumber,asc' }, { enabled: open })
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <button ref={ref} type="button" className={triggerCls} disabled={disabled} {...aria}>
          <span className={cn('flex-1 truncate', !value && 'text-muted-foreground')}>
            {value ? `${formatPlate(value.registrationNumber)} · ${[value.make, value.model].filter(Boolean).join(' ') || VEHICLE_CATEGORY_LABELS[value.category]}` : placeholder}
          </span>
          <ChevronsUpDown className="size-4 opacity-50" />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content align="start" sideOffset={4} className="z-[60] w-[var(--radix-popover-trigger-width)] min-w-64 rounded-lg border border-border bg-surface p-2 shadow-xl">
          <Input autoFocus value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search vehicle number, e.g. MH12" aria-label="Search vehicles" />
          <ul role="listbox" className="scrollbar-thin mt-2 max-h-64 overflow-y-auto">
            {value && (
              <li>
                <button type="button" className="w-full rounded-md px-2 py-1.5 text-left text-sm text-muted-foreground hover:bg-surface-muted" onClick={() => { onChange(null); setOpen(false) }}>
                  No vehicle
                </button>
              </li>
            )}
            {vehicles.isLoading && <li className="px-2 py-2 text-sm text-muted-foreground">Loading vehicles…</li>}
            {vehicles.data?.content.length === 0 && <li className="px-2 py-2 text-sm text-muted-foreground">No approved vehicles match.</li>}
            {vehicles.data?.content.map((v) => (
              <li key={v.id}>
                <button
                  type="button"
                  role="option"
                  aria-selected={v.id === value?.id}
                  onClick={() => {
                    onChange(v)
                    setOpen(false)
                    setSearch('')
                  }}
                  className="flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-surface-muted"
                >
                  <span className="min-w-0">
                    <span className="block font-mono font-semibold text-heading">{formatPlate(v.registrationNumber)}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {[v.make, v.model].filter(Boolean).join(' ') || '—'} · {v.flat?.label ?? v.ownerName ?? VEHICLE_CATEGORY_LABELS[v.category]}
                      {v.assignedSlot ? ` · slot ${v.assignedSlot.number}` : ''}
                    </span>
                  </span>
                  {v.id === value?.id && <Check className="size-4 shrink-0 text-primary" />}
                </button>
              </li>
            ))}
          </ul>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
})

interface SlotSelectProps {
  slots: ParkingSlot[] | undefined
  value: string
  onChange: (slotId: string) => void
  /** Only slots with these usages (the backend rule for the allocation/request type). */
  usages?: ParkingUsage[]
  vehicleType?: VehicleType | null
  /** Always list this slot (e.g. the one the admin clicked), even if the filters would hide it. */
  includeId?: string
  excludeId?: string
  loading?: boolean
  id?: string
  'aria-invalid'?: boolean
  'aria-describedby'?: string
}

/**
 * Native select of slots that are free right now, grouped by area. A hint only: the server re-checks the chosen
 * period and answers 409 if the slot was taken meanwhile.
 */
export function SlotSelect({ slots, value, onChange, usages, vehicleType, includeId, excludeId, loading, ...aria }: SlotSelectProps) {
  const groups = useMemo(() => {
    const free = (slots ?? []).filter(
      (s) =>
        s.id === includeId ||
        (s.id !== excludeId && s.status === 'AVAILABLE' && (!usages || usages.includes(s.usage)) && (!vehicleType || s.vehicleTypes.includes(vehicleType))),
    )
    const byArea = new Map<string, { name: string; slots: ParkingSlot[] }>()
    for (const s of free) {
      const g = byArea.get(s.area.id) ?? { name: s.area.name, slots: [] }
      g.slots.push(s)
      byArea.set(s.area.id, g)
    }
    return [...byArea.values()].sort((a, b) => a.name.localeCompare(b.name))
  }, [slots, usages, vehicleType, includeId, excludeId])
  const count = groups.reduce((n, g) => n + g.slots.length, 0)
  return (
    <select
      className="h-9 w-full cursor-pointer rounded-md border border-input bg-surface px-3 text-sm text-heading shadow-xs focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/25 aria-invalid:border-danger"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      {...aria}
    >
      <option value="">{loading ? 'Loading slots…' : count ? `Choose a slot (${count} free)` : 'No suitable free slot'}</option>
      {groups.map((g) => (
        <optgroup key={g.name} label={g.name}>
          {g.slots.map((s) => (
            <option key={s.id} value={s.id}>
              {s.number} · {PARKING_USAGE_LABELS[s.usage]}
              {s.id === includeId && s.status !== 'AVAILABLE' ? ' (not free)' : ''}
            </option>
          ))}
        </optgroup>
      ))}
    </select>
  )
}
