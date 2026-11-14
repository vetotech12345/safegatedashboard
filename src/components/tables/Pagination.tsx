import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/input'
import { formatNumber } from '@/utils/format'

const SIZES = [10, 20, 50, 100]

export function Pagination({
  page,
  size,
  totalElements,
  totalPages,
  onPageChange,
  onSizeChange,
}: {
  page: number
  size: number
  totalElements: number
  totalPages: number
  onPageChange: (page: number) => void
  onSizeChange?: (size: number) => void
}) {
  const from = totalElements === 0 ? 0 : page * size + 1
  const to = Math.min(totalElements, (page + 1) * size)
  return (
    <nav
      aria-label="Pagination"
      className="no-print flex flex-col gap-3 border-t border-border px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between"
    >
      <p className="tabular text-muted-foreground">
        Showing <span className="font-medium text-heading">{formatNumber(from)}</span>–
        <span className="font-medium text-heading">{formatNumber(to)}</span> of{' '}
        <span className="font-medium text-heading">{formatNumber(totalElements)}</span>
      </p>
      <div className="flex items-center gap-2">
        {onSizeChange && (
          <label className="hidden items-center gap-2 text-muted-foreground sm:flex">
            Rows
            <Select
              className="h-8 w-20"
              value={String(size)}
              onChange={(e) => onSizeChange(Number(e.target.value))}
              options={SIZES.map((s) => ({ value: String(s), label: String(s) }))}
            />
          </label>
        )}
        <Button variant="outline" size="sm" onClick={() => onPageChange(page - 1)} disabled={page <= 0} aria-label="Previous page">
          <ChevronLeft /> <span className="sm:hidden lg:inline">Previous</span>
        </Button>
        <span className="tabular min-w-16 text-center text-muted-foreground">
          {page + 1} / {Math.max(1, totalPages)}
        </span>
        <Button
          variant="outline"
          size="sm"
          onClick={() => onPageChange(page + 1)}
          disabled={page + 1 >= totalPages}
          aria-label="Next page"
        >
          <span className="sm:hidden lg:inline">Next</span> <ChevronRight />
        </Button>
      </div>
    </nav>
  )
}
