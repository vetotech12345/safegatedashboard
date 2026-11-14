import { Check, ChevronsUpDown, X } from 'lucide-react'
import { Popover } from 'radix-ui'
import { forwardRef, useMemo, useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import type { FlatRef } from '@/types/api'
import { cn } from '@/utils/cn'
import { useSocietyFlats } from '../hooks'

function useFilteredFlats(search: string) {
  const flats = useSocietyFlats()
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    const all = flats.data ?? []
    return (q ? all.filter((f) => f.label.toLowerCase().includes(q)) : all).slice(0, 80)
  }, [flats.data, search])
  return { flats, filtered }
}

const triggerCls =
  'flex h-9 w-full items-center gap-2 rounded-md border border-input bg-surface px-3 text-left text-sm shadow-xs focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/25 aria-invalid:border-danger disabled:opacity-60'

/** Searchable picker over the society's active flats (GET /society/flats). */
export const FlatPicker = forwardRef<HTMLButtonElement, {
  value: string | undefined
  onChange: (flatId: string, flat: FlatRef) => void
  exclude?: string[]
  disabled?: boolean
  id?: string
  'aria-invalid'?: boolean
  'aria-describedby'?: string
}>(function FlatPicker({ value, onChange, exclude = [], disabled, ...aria }, ref) {
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')
  const { flats, filtered } = useFilteredFlats(search)
  const selected = flats.data?.find((f) => f.id === value)
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <button ref={ref} type="button" className={triggerCls} disabled={disabled} {...aria}>
          <span className={cn('flex-1 truncate', !selected && 'text-muted-foreground')}>{selected?.label ?? 'Select a flat'}</span>
          <ChevronsUpDown className="size-4 opacity-50" />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content align="start" sideOffset={4} className="z-[60] w-[var(--radix-popover-trigger-width)] min-w-56 rounded-lg border border-border bg-surface p-2 shadow-xl">
          <Input autoFocus value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search flat, e.g. A-12" aria-label="Search flats" />
          <ul role="listbox" className="scrollbar-thin mt-2 max-h-60 overflow-y-auto">
            {flats.isLoading && <li className="px-2 py-2 text-sm text-muted-foreground">Loading flats…</li>}
            {!flats.isLoading && filtered.length === 0 && <li className="px-2 py-2 text-sm text-muted-foreground">No matching flats.</li>}
            {filtered.map((f) => {
              const excluded = exclude.includes(f.id)
              return (
                <li key={f.id}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={f.id === value}
                    disabled={excluded}
                    onClick={() => {
                      onChange(f.id, f)
                      setOpen(false)
                      setSearch('')
                    }}
                    className="flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-sm hover:bg-surface-muted disabled:opacity-40"
                  >
                    {f.label}
                    {f.id === value && <Check className="size-4 text-primary" />}
                  </button>
                </li>
              )
            })}
          </ul>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
})

/** Multi-select flats (domestic staff assignments). */
export function FlatMultiPicker({ value, onChange, ...aria }: {
  value: string[]
  onChange: (ids: string[]) => void
  id?: string
  'aria-invalid'?: boolean
  'aria-describedby'?: string
  'aria-required'?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')
  const { flats, filtered } = useFilteredFlats(search)
  const byId = new Map((flats.data ?? []).map((f) => [f.id, f]))
  const toggle = (flatId: string) => onChange(value.includes(flatId) ? value.filter((x) => x !== flatId) : [...value, flatId])
  return (
    <div className="space-y-2">
      <Popover.Root open={open} onOpenChange={setOpen}>
        <Popover.Trigger asChild>
          <button type="button" className={triggerCls} {...aria}>
            <span className="flex-1 truncate text-muted-foreground">{value.length ? `${value.length} flat${value.length > 1 ? 's' : ''} selected` : 'Assign flats'}</span>
            <ChevronsUpDown className="size-4 opacity-50" />
          </button>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content align="start" sideOffset={4} className="z-[60] w-[var(--radix-popover-trigger-width)] min-w-56 rounded-lg border border-border bg-surface p-2 shadow-xl">
            <Input autoFocus value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search flat" aria-label="Search flats" />
            <ul role="listbox" aria-multiselectable className="scrollbar-thin mt-2 max-h-60 overflow-y-auto">
              {filtered.map((f) => (
                <li key={f.id}>
                  <button type="button" role="option" aria-selected={value.includes(f.id)} onClick={() => toggle(f.id)} className="flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-sm hover:bg-surface-muted">
                    {f.label}
                    {value.includes(f.id) && <Check className="size-4 text-primary" />}
                  </button>
                </li>
              ))}
            </ul>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
      {value.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {value.map((flatId) => (
            <Badge key={flatId} tone="primary" className="pr-1">
              {byId.get(flatId)?.label ?? 'Flat'}
              <button type="button" onClick={() => toggle(flatId)} aria-label={`Remove ${byId.get(flatId)?.label ?? 'flat'}`} className="rounded-full p-0.5 hover:bg-primary/15">
                <X className="size-3" />
              </button>
            </Badge>
          ))}
        </div>
      )}
    </div>
  )
}
