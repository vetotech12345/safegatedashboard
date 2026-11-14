import type { ReactNode } from 'react'
import { cn } from '@/utils/cn'

export interface DetailItem {
  label: string
  value: ReactNode
  full?: boolean
}

/** Label/value grid for detail pages. */
export function DetailList({ items, className, columns = 2 }: { items: DetailItem[]; className?: string; columns?: 1 | 2 | 3 }) {
  const cols = { 1: '', 2: 'sm:grid-cols-2', 3: 'sm:grid-cols-2 lg:grid-cols-3' }
  return (
    <dl className={cn('grid gap-x-6 gap-y-4', cols[columns], className)}>
      {items.map((item) => (
        <div key={item.label} className={cn('min-w-0', item.full && 'sm:col-span-full')}>
          <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{item.label}</dt>
          <dd className="mt-1 break-words text-sm text-heading">{item.value ?? '—'}</dd>
        </div>
      ))}
    </dl>
  )
}
