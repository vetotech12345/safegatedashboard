import { ChevronRight } from 'lucide-react'
import { Link, useMatches } from 'react-router'

export interface RouteHandle {
  crumb?: string
}

/** Built from `handle.crumb` on the matched routes. */
export function Breadcrumbs() {
  const matches = useMatches()
  const crumbs = matches
    .filter((m) => (m.handle as RouteHandle | undefined)?.crumb)
    .map((m) => ({ label: (m.handle as RouteHandle).crumb!, to: m.pathname }))
  if (crumbs.length === 0) return null
  return (
    <nav aria-label="Breadcrumb" className="min-w-0">
      <ol className="flex min-w-0 items-center gap-1.5 text-sm">
        {crumbs.map((c, i) => {
          const last = i === crumbs.length - 1
          return (
            <li key={c.to + c.label} className="flex min-w-0 items-center gap-1.5">
              {i > 0 && <ChevronRight className="size-3.5 shrink-0 text-muted-foreground/60" aria-hidden />}
              {last ? (
                <span aria-current="page" className="truncate font-medium text-heading">
                  {c.label}
                </span>
              ) : (
                <Link to={c.to} className="truncate text-muted-foreground hover:text-heading">
                  {c.label}
                </Link>
              )}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
