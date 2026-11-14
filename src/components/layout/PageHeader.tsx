import { ArrowLeft } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { cn } from '@/utils/cn'

export function PageHeader({
  title,
  description,
  actions,
  backTo,
  backLabel = 'Back',
  meta,
  className,
}: {
  title: string
  description?: ReactNode
  actions?: ReactNode
  backTo?: string
  backLabel?: string
  meta?: ReactNode
  className?: string
}) {
  useDocumentTitle(title)
  return (
    <div className={cn('mb-6', className)}>
      {backTo && (
        <Link
          to={backTo}
          className="no-print mb-3 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-heading"
        >
          <ArrowLeft className="size-4" /> {backLabel}
        </Link>
      )}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">{title}</h1>
            {meta}
          </div>
          {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
        </div>
        {actions && <div className="no-print flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </div>
  )
}
