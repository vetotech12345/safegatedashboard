import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/utils/cn'
import { formatNumber } from '@/utils/format'

const tones = {
  primary: 'bg-primary text-primary-foreground',
  accent: 'bg-accent-soft text-accent',
  success: 'bg-success-soft text-success',
  warning: 'bg-warning-soft text-warning',
  danger: 'bg-danger-soft text-danger',
  neutral: 'bg-surface-muted text-muted-foreground',
}

export function StatCard({
  label,
  value,
  icon: Icon,
  tone = 'primary',
  hint,
  to,
  loading,
}: {
  label: string
  value: number | null | undefined
  icon: LucideIcon
  tone?: keyof typeof tones
  hint?: ReactNode
  to?: string
  loading?: boolean
}) {
  const body = (
    <>
      <div className="flex items-center gap-3">
        <span className={cn('flex size-10 shrink-0 items-center justify-center rounded-full', tones[tone])}>
          <Icon className="size-[18px]" aria-hidden />
        </span>
        <div className="min-w-0">
          <p className="truncate text-xs font-medium text-muted-foreground">{label}</p>
          {loading ? (
            <Skeleton className="mt-1 h-7 w-16" />
          ) : (
            <p className="tabular text-2xl font-semibold leading-tight tracking-tight text-heading">{formatNumber(value)}</p>
          )}
        </div>
      </div>
      {hint && <p className="mt-2 truncate text-xs text-muted-foreground">{hint}</p>}
    </>
  )
  const cls =
    'block rounded-xl border border-border bg-surface p-4 shadow-xs transition-colors'
  if (to) {
    return (
      <Link to={to} className={cn(cls, 'hover:border-primary/40 hover:shadow-sm focus-visible:ring-2 focus-visible:ring-ring')}>
        {body}
      </Link>
    )
  }
  return <div className={cls}>{body}</div>
}
