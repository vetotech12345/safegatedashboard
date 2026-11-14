import { FlaskConical } from 'lucide-react'
import { env } from '@/config/env'
import { Tooltip } from '@/components/ui/tooltip'

/** Visible whenever the app runs on the in-browser mock API, so sample data is never mistaken for live data. */
export function MockModeBadge({ compact }: { compact?: boolean }) {
  if (!env.useMock) return null
  return (
    <Tooltip content="All data is fictional sample data served in the browser. Nothing reaches the Spring Boot backend.">
      <span
        className="inline-flex items-center gap-1.5 rounded-full border border-warning/40 bg-warning-soft px-2.5 py-1 text-xs font-semibold text-warning"
        data-testid="mock-mode-badge"
      >
        <FlaskConical className="size-3.5" />
        {compact ? 'Mock' : 'Mock data mode'}
      </span>
    </Tooltip>
  )
}
