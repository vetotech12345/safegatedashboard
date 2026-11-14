import { useTable, type RowData } from '@tanstack/react-table'
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react'
import type { ReactNode } from 'react'
import { EmptyState, ErrorState, ListSkeleton } from '@/components/feedback/States'
import { useIsMobile } from '@/hooks/useMediaQuery'
import { useUiStore } from '@/store/uiStore'
import { cn } from '@/utils/cn'
import { tableFeatureSet, type Columns } from './columns'
import { Pagination } from './Pagination'

const EMPTY: never[] = []

export interface DataTableProps<T extends RowData> {
  columns: Columns<T>
  data: T[] | undefined
  getRowId: (row: T) => string
  /** Server pagination (Spring Page). Omit for unpaginated lists. */
  pagination?: {
    page: number
    size: number
    totalElements: number
    totalPages: number
    onPageChange: (page: number) => void
    onSizeChange?: (size: number) => void
  }
  /** Current sort, "field,asc" | "field,desc". */
  sort?: string
  onSortChange?: (sort: string | undefined) => void
  isLoading?: boolean
  isFetching?: boolean
  error?: unknown
  onRetry?: () => void
  emptyTitle?: string
  emptyDescription?: ReactNode
  emptyAction?: ReactNode
  filtered?: boolean
  onRowClick?: (row: T) => void
  /** Card renderer for phones (tables become hard to read below ~768px). */
  renderCard?: (row: T) => ReactNode
  caption?: string
  className?: string
}

function nextSort(current: string | undefined, field: string): string | undefined {
  const [f, dir] = (current ?? '').split(',')
  if (f !== field) return `${field},asc`
  if (dir === 'asc') return `${field},desc`
  return undefined
}

export function DataTable<T extends RowData>({
  columns,
  data,
  getRowId,
  pagination,
  sort,
  onSortChange,
  isLoading,
  isFetching,
  error,
  onRetry,
  emptyTitle = 'Nothing here yet',
  emptyDescription,
  emptyAction,
  filtered,
  onRowClick,
  renderCard,
  caption,
  className,
}: DataTableProps<T>) {
  const isMobile = useIsMobile()
  const compact = useUiStore((s) => s.compactTables)
  const table = useTable({
    features: tableFeatureSet,
    columns,
    data: data ?? (EMPTY as T[]),
    getRowId: (row) => getRowId(row),
  })
  const [sortField, sortDir] = (sort ?? '').split(',')
  const rows = table.getRowModel().rows

  let body: ReactNode
  if (isLoading) {
    body = <ListSkeleton rows={Math.min(pagination?.size ?? 6, 8)} />
  } else if (error) {
    body = <ErrorState error={error} onRetry={onRetry} />
  } else if (rows.length === 0) {
    body = <EmptyState title={filtered ? 'No matching results' : emptyTitle} description={filtered ? 'Try a different search or clear the filters.' : emptyDescription} action={filtered ? undefined : emptyAction} filtered={filtered} />
  } else if (isMobile && renderCard) {
    body = (
      <ul className="divide-y divide-border">
        {rows.map((row) => (
          <li key={row.id}>
            {onRowClick ? (
              // Not a <button>: cards may contain their own action buttons.
              <div
                role="button"
                tabIndex={0}
                data-row-card
                className="block w-full cursor-pointer px-4 py-3 text-left hover:bg-surface-muted/60 focus-visible:bg-surface-muted focus-visible:outline-none"
                onClick={(e) => {
                  if ((e.target as HTMLElement).closest('button, a, input, select')) return
                  onRowClick(row.original)
                }}
                onKeyDown={(e) => {
                  if ((e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget) {
                    e.preventDefault()
                    onRowClick(row.original)
                  }
                }}
              >
                {renderCard(row.original)}
              </div>
            ) : (
              <div className="px-4 py-3">{renderCard(row.original)}</div>
            )}
          </li>
        ))}
      </ul>
    )
  } else {
    body = (
      <div className="scrollbar-thin overflow-x-auto">
        <table className="w-full min-w-[640px] border-collapse text-left text-sm">
          {caption && <caption className="sr-only">{caption}</caption>}
          <thead>
            {table.getHeaderGroups().map((group) => (
              <tr key={group.id} className="border-b border-border bg-surface-muted/60">
                {group.headers.map((header) => {
                  const meta = header.column.columnDef.meta
                  const field = meta?.sortField
                  const active = field && field === sortField
                  return (
                    <th
                      key={header.id}
                      scope="col"
                      aria-sort={active ? (sortDir === 'desc' ? 'descending' : 'ascending') : undefined}
                      className={cn(
                        'whitespace-nowrap px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground',
                        meta?.hideOnTablet && 'hidden xl:table-cell',
                        meta?.headerClassName,
                      )}
                    >
                      {header.isPlaceholder ? null : field && onSortChange ? (
                        <button
                          type="button"
                          className="-mx-1 inline-flex items-center gap-1 rounded px-1 uppercase hover:text-heading focus-visible:ring-2 focus-visible:ring-ring"
                          onClick={() => onSortChange(nextSort(sort, field))}
                        >
                          <table.FlexRender header={header} />
                          {active ? (
                            sortDir === 'desc' ? <ArrowDown className="size-3.5" /> : <ArrowUp className="size-3.5" />
                          ) : (
                            <ArrowUpDown className="size-3.5 opacity-40" />
                          )}
                        </button>
                      ) : (
                        <table.FlexRender header={header} />
                      )}
                    </th>
                  )
                })}
              </tr>
            ))}
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map((row) => (
              <tr
                key={row.id}
                className={cn(
                  'transition-colors',
                  onRowClick && 'cursor-pointer hover:bg-surface-muted/60 focus-visible:bg-surface-muted focus-visible:outline-none',
                )}
                tabIndex={onRowClick ? 0 : undefined}
                onClick={onRowClick ? (e) => {
                  // Let buttons/links inside the row handle their own clicks.
                  if ((e.target as HTMLElement).closest('button, a, input, select, [role="menuitem"]')) return
                  onRowClick(row.original)
                } : undefined}
                onKeyDown={onRowClick ? (e) => {
                  if (e.key === 'Enter' && e.target === e.currentTarget) onRowClick(row.original)
                } : undefined}
              >
                {row.getAllCells().map((cell) => {
                  const meta = cell.column.columnDef.meta
                  return (
                    <td
                      key={cell.id}
                      className={cn(
                        'px-4 align-middle text-foreground',
                        compact ? 'py-2' : 'py-3',
                        meta?.hideOnTablet && 'hidden xl:table-cell',
                        meta?.className,
                      )}
                    >
                      <table.FlexRender cell={cell} />
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )
  }

  return (
    <div className={cn('relative overflow-hidden rounded-xl border border-border bg-surface shadow-xs', className)}>
      {isFetching && !isLoading && (
        <div className="absolute inset-x-0 top-0 h-0.5 overflow-hidden" aria-hidden>
          <div className="h-full w-1/3 animate-pulse bg-primary" />
        </div>
      )}
      {body}
      {pagination && !isLoading && !error && pagination.totalElements > 0 && (
        <Pagination {...pagination} />
      )}
    </div>
  )
}
