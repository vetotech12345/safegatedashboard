import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/utils/cn'
import { formatNumber } from '@/utils/format'

const tones = {
  primary: 'bg-primary-soft text-primary',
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
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-medium text-muted-foreground">{label}</p>
        <span className={cn('flex size-9 shrink-0 items-center justify-center rounded-lg', tones[tone])}>
          <Icon className="size-[18px]" aria-hidden />
        </span>
      </div>
      {loading ? (
        <Skeleton className="mt-2 h-8 w-16" />
      ) : (
        <p className="tabular mt-1 text-[28px] font-semibold leading-tight tracking-tight text-heading">{formatNumber(value)}</p>
      )}
      {hint && <p className="mt-1 truncate text-xs text-muted-foreground">{hint}</p>}
    </>
  )
  const cls =
    'block rounded-xl border border-border bg-surface p-4 shadow-xs transition-colors sm:p-5'
  if (to) {
    return (
      <Link to={to} className={cn(cls, 'hover:border-primary/40 hover:shadow-sm focus-visible:ring-2 focus-visible:ring-ring')}>
        {body}
      </Link>
    )
  }
  return <div className={cls}>{body}</div>
}
