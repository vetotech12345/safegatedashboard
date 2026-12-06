import { Download } from 'lucide-react'
import { FilterSelect, SearchInput, TableToolbar } from '@/components/tables/TableToolbar'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { FlatPicker } from '@/features/flats/components/FlatPicker'
import type { ListParams } from '@/hooks/useListParams'
import { optionsFrom } from '@/types/labels'

/** Date range, flat, status, type and search. All of them filter in the browser (see filters.ts). */
export function PassFilterBar({
  list,
  statusLabels,
  typeLabel,
  typeLabels,
  searchPlaceholder,
  exportCount,
  onExport,
}: {
  list: ListParams
  statusLabels: Record<string, string>
  typeLabel: string
  typeLabels: Record<string, string>
  searchPlaceholder: string
  exportCount: number
  onExport: () => void
}) {
  const f = list.filters
  return (
    <TableToolbar
      showReset={!!(list.q || f.from || f.to || f.flatId || f.status || f.type)}
      onReset={() => list.setFilters({ q: undefined, from: undefined, to: undefined, flatId: undefined, status: undefined, type: undefined })}
      actions={
        <Button variant="outline" size="sm" onClick={onExport} disabled={!exportCount}>
          <Download /> Export {exportCount} to CSV
        </Button>
      }
    >
      <SearchInput value={list.q} onChange={list.setQ} placeholder={searchPlaceholder} />
      <Input type="date" aria-label="Valid on or after" title="Valid on or after" className="w-full sm:w-40" value={f.from ?? ''} max={f.to} onChange={(e) => list.setFilter('from', e.target.value || undefined)} />
      <Input type="date" aria-label="Valid on or before" title="Valid on or before" className="w-full sm:w-40" value={f.to ?? ''} min={f.from} onChange={(e) => list.setFilter('to', e.target.value || undefined)} />
      <div className="w-full sm:w-44">
        <FlatPicker value={f.flatId} onChange={(id) => list.setFilter('flatId', id)} aria-label="Flat" />
      </div>
      <FilterSelect label="Status" value={f.status} onChange={(v) => list.setFilter('status', v)} options={optionsFrom(statusLabels)} />
      <FilterSelect label={typeLabel} value={f.type} onChange={(v) => list.setFilter('type', v)} options={optionsFrom(typeLabels)} />
    </TableToolbar>
  )
}
