import { BarChart3, Table2 } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { ErrorState } from '@/components/feedback/States'
import { Button } from '@/components/ui/button'
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/utils/cn'

export interface ChartTable {
  columns: string[]
  rows: (string | number)[][]
}

/**
 * Card for a chart with a table-view twin: every value stays readable without hovering
 * and without relying on color (some chart hues are below 3:1 on the light surface).
 * While refetching, the previous render stays visible at reduced opacity (no skeleton flash).
 */
export function ChartCard({
  title,
  description,
  table,
  isLoading,
  isFetching,
  error,
  onRetry,
  actions,
  height = 260,
  className,
  children,
}: {
  title: string
  description?: ReactNode
  table?: ChartTable
  isLoading?: boolean
  isFetching?: boolean
  error?: unknown
  onRetry?: () => void
  actions?: ReactNode
  height?: number
  className?: string
  children: ReactNode
}) {
  const [showTable, setShowTable] = useState(false)
  return (
    <Card className={cn('flex min-w-0 flex-col', className)}>
      <CardHeader className="flex-nowrap">
        <div className="min-w-0">
          <CardTitle>{title}</CardTitle>
          {description && <CardDescription>{description}</CardDescription>}
        </div>
        <div className="no-print flex items-center gap-1">
          {actions}
          {table && !error && (
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => setShowTable((v) => !v)}
              aria-pressed={showTable}
              aria-label={showTable ? `Show ${title} as chart` : `Show ${title} as table`}
              title={showTable ? 'Show chart' : 'Show table'}
            >
              {showTable ? <BarChart3 /> : <Table2 />}
            </Button>
          )}
        </div>
      </CardHeader>
      <div className="min-w-0 flex-1 px-3 pb-4 pt-3 sm:px-5">
        {error ? (
          <ErrorState error={error} onRetry={onRetry} compact />
        ) : isLoading ? (
          <Skeleton className="w-full rounded-lg" style={{ height }} />
        ) : showTable && table ? (
          <div className="scrollbar-thin overflow-auto rounded-lg border border-border" style={{ maxHeight: height }}>
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-surface-muted">
                <tr>
                  {table.columns.map((c, i) => (
                    <th key={c} scope="col" className={cn('px-3 py-2 text-left text-xs font-semibold text-muted-foreground', i > 0 && 'text-right')}>
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {table.rows.map((row, r) => (
                  <tr key={r}>
                    {row.map((v, i) => (
                      <td key={i} className={cn('px-3 py-1.5', i > 0 && 'tabular text-right text-heading')}>
                        {v}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className={cn('transition-opacity', isFetching && 'opacity-60')} style={{ minHeight: height }}>
            {children}
          </div>
        )}
      </div>
    </Card>
  )
}
