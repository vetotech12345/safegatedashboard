import { Link } from 'react-router'
import { EmptyState } from '@/components/feedback/States'
import { cn } from '@/utils/cn'
import { formatNumber, formatPercent } from '@/utils/format'

export interface BarListItem {
  key: string
  label: string
  value: number
  to?: string
}

/**
 * Ranked horizontal bars for part-to-whole and category counts (instead of a donut):
 * one hue, largest first, bars on one baseline, value printed at the tip in text ink.
 */
export function BarList({
  items,
  total,
  sort = true,
  showShare = true,
  emptyText = 'No data in this period.',
}: {
  items: BarListItem[]
  total?: number
  sort?: boolean
  showShare?: boolean
  emptyText?: string
}) {
  const rows = sort ? [...items].sort((a, b) => b.value - a.value) : items
  const sum = total ?? rows.reduce((acc, r) => acc + r.value, 0)
  const max = Math.max(1, ...rows.map((r) => r.value))
  if (!rows.length || sum === 0) return <EmptyState title={emptyText} className="py-10" />

  return (
    <ul className="space-y-3">
      {rows.map((row) => {
        const width = row.value === 0 ? 0 : Math.max(2, (row.value / max) * 100)
        const label = `${row.label}: ${formatNumber(row.value)}${showShare ? ` (${formatPercent(row.value, sum)})` : ''}`
        const content = (
          <>
            <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
              <span className="truncate text-foreground">{row.label}</span>
              <span className="shrink-0">
                <span className="tabular font-semibold text-heading">{formatNumber(row.value)}</span>
                {showShare && <span className="tabular ml-1.5 text-xs text-muted-foreground">{formatPercent(row.value, sum)}</span>}
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-surface-muted" aria-hidden>
              <div
                className="h-2 rounded-full bg-chart-1 transition-[width] duration-300 group-hover:brightness-110"
                style={{ width: `${width}%` }}
              />
            </div>
          </>
        )
        return (
          <li key={row.key} title={label}>
            {row.to ? (
              <Link to={row.to} aria-label={label} className={cn('group block rounded-md p-1 -m-1 hover:bg-surface-muted/60 focus-visible:ring-2 focus-visible:ring-ring')}>
                {content}
              </Link>
            ) : (
              <div className="group" role="img" aria-label={label}>
                {content}
              </div>
            )}
          </li>
        )
      })}
    </ul>
  )
}

/** One ratio against its whole: fill in the accent, track a lighter step of the same hue. */
export function Meter({ label, value, total, hint }: { label: string; value: number; total: number; hint?: string }) {
  const pct = total ? Math.min(100, (value / total) * 100) : 0
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
        <span className="text-foreground">{label}</span>
        <span>
          <span className="tabular font-semibold text-heading">{formatNumber(value)}</span>
          <span className="tabular text-muted-foreground"> / {formatNumber(total)}</span>
        </span>
      </div>
      <div
        className="h-2 w-full rounded-full bg-chart-track"
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={value}
      >
        <div className="h-2 rounded-full bg-chart-1" style={{ width: `${pct}%` }} />
      </div>
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </div>
  )
}
