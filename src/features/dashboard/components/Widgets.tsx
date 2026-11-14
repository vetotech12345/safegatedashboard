import { ArrowRight } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { EmptyState, ErrorState, ListSkeleton } from '@/components/feedback/States'
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { cn } from '@/utils/cn'

/** Dashboard list card: header with "View all", body with loading / error / empty states. */
export function WidgetCard({
  title,
  description,
  viewAllTo,
  viewAllLabel = 'View all',
  isLoading,
  error,
  onRetry,
  isEmpty,
  emptyText = 'Nothing to show yet.',
  className,
  children,
}: {
  title: string
  description?: ReactNode
  viewAllTo?: string
  viewAllLabel?: string
  isLoading?: boolean
  error?: unknown
  onRetry?: () => void
  isEmpty?: boolean
  emptyText?: string
  className?: string
  children: ReactNode
}) {
  return (
    <Card className={cn('flex min-w-0 flex-col', className)}>
      <CardHeader className="pb-3">
        <div className="min-w-0">
          <CardTitle>{title}</CardTitle>
          {description && <CardDescription>{description}</CardDescription>}
        </div>
        {viewAllTo && (
          <Link to={viewAllTo} className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
            {viewAllLabel} <ArrowRight className="size-3.5" />
          </Link>
        )}
      </CardHeader>
      <div className="min-w-0 flex-1 pb-2">
        {isLoading ? (
          <ListSkeleton rows={4} />
        ) : error ? (
          <ErrorState error={error} onRetry={onRetry} compact />
        ) : isEmpty ? (
          <EmptyState title={emptyText} className="py-8" />
        ) : (
          children
        )}
      </div>
    </Card>
  )
}

export function WidgetRow({ to, children, className }: { to?: string; children: ReactNode; className?: string }) {
  const cls = cn('flex items-center gap-3 px-5 py-2.5', className)
  if (to) {
    return (
      <li>
        <Link to={to} className={cn(cls, 'hover:bg-surface-muted/60 focus-visible:bg-surface-muted focus-visible:outline-none')}>
          {children}
        </Link>
      </li>
    )
  }
  return <li className={cls}>{children}</li>
}
