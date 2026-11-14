import { AlertTriangle, CloudOff, Inbox, Info, Lock, RefreshCw, SearchX } from 'lucide-react'
import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { toApiError } from '@/services/apiError'
import { cn } from '@/utils/cn'

export function EmptyState({
  title,
  description,
  icon,
  action,
  className,
  filtered,
}: {
  title: string
  description?: ReactNode
  icon?: ReactNode
  action?: ReactNode
  className?: string
  /** Empty because of search/filters rather than no data at all. */
  filtered?: boolean
}) {
  return (
    <div className={cn('flex flex-col items-center justify-center px-6 py-12 text-center', className)}>
      <div className="mb-3 flex size-11 items-center justify-center rounded-full bg-surface-muted text-muted-foreground">
        {icon ?? (filtered ? <SearchX className="size-5" /> : <Inbox className="size-5" />)}
      </div>
      <p className="font-medium text-heading">{title}</p>
      {description && <p className="mt-1 max-w-sm text-sm text-muted-foreground">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

/** Error panel with a message the backend marked as safe to show, plus retry. */
export function ErrorState({ error, onRetry, className, compact }: {
  error: unknown
  onRetry?: () => void
  className?: string
  compact?: boolean
}) {
  const apiError = toApiError(error)
  const icon =
    apiError.kind === 'network' || apiError.kind === 'timeout' ? (
      <CloudOff className="size-5" />
    ) : apiError.kind === 'forbidden' ? (
      <Lock className="size-5" />
    ) : (
      <AlertTriangle className="size-5" />
    )
  const title =
    apiError.kind === 'forbidden'
      ? 'Access denied'
      : apiError.kind === 'notFound'
        ? 'Not found'
        : apiError.kind === 'network'
          ? "Can't reach the server"
          : "Couldn't load this"
  return (
    <div
      role="alert"
      className={cn('flex flex-col items-center justify-center px-6 text-center', compact ? 'py-6' : 'py-12', className)}
    >
      <div className="mb-3 flex size-11 items-center justify-center rounded-full bg-danger-soft text-danger">{icon}</div>
      <p className="font-medium text-heading">{title}</p>
      <p className="mt-1 max-w-md text-sm text-muted-foreground">{apiError.message}</p>
      {onRetry && apiError.kind !== 'forbidden' && apiError.kind !== 'notFound' && (
        <Button variant="outline" size="sm" className="mt-4" onClick={onRetry}>
          <RefreshCw /> Try again
        </Button>
      )}
    </div>
  )
}

/** Shown where the brief asks for something the backend does not provide yet. */
export function NotAvailable({ title, children, className }: { title: string; children?: ReactNode; className?: string }) {
  return (
    <div className={cn('flex gap-3 rounded-lg border border-dashed border-border bg-surface-muted/50 p-4 text-sm', className)}>
      <Info className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
      <div>
        <p className="font-medium text-heading">{title}</p>
        <p className="mt-0.5 text-muted-foreground">
          {children ?? 'The backend does not provide this yet. See docs/MISSING_BACKEND_APIS.md.'}
        </p>
      </div>
    </div>
  )
}

export function InlineAlert({ tone = 'info', title, children, className }: {
  tone?: 'info' | 'warning' | 'danger' | 'success'
  title?: string
  children?: ReactNode
  className?: string
}) {
  const tones = {
    info: 'border-primary/20 bg-primary-soft text-primary',
    warning: 'border-warning/30 bg-warning-soft text-warning',
    danger: 'border-danger/25 bg-danger-soft text-danger',
    success: 'border-success/25 bg-success-soft text-success',
  }
  return (
    <div role="status" className={cn('flex gap-2.5 rounded-lg border px-3.5 py-3 text-sm', tones[tone], className)}>
      {tone === 'info' ? <Info className="mt-0.5 size-4 shrink-0" /> : <AlertTriangle className="mt-0.5 size-4 shrink-0" />}
      <div className="min-w-0">
        {title && <p className="font-medium">{title}</p>}
        {children && <div className={cn(title && 'mt-0.5', 'text-foreground')}>{children}</div>}
      </div>
    </div>
  )
}

export function ListSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="divide-y divide-border" aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-4 px-4 py-3.5">
          <Skeleton className="size-8 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-3.5 w-1/3" />
            <Skeleton className="h-3 w-1/2" />
          </div>
          <Skeleton className="h-5 w-16 rounded-full" />
        </div>
      ))}
    </div>
  )
}

export function PageSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading">
      <Skeleton className="h-8 w-56" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-28 rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-72 rounded-xl" />
    </div>
  )
}
