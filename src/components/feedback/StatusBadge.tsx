import { Badge, type BadgeTone } from '@/components/ui/badge'
import { statusTone } from './statusTone'
import { humanize } from '@/utils/format'

export function StatusBadge({
  status,
  labels,
  tone,
  className,
}: {
  status: string | null | undefined
  labels?: Record<string, string>
  tone?: BadgeTone
  className?: string
}) {
  if (!status) return <span className="text-muted-foreground">—</span>
  return (
    <Badge tone={tone ?? statusTone(status)} dot className={className}>
      {labels?.[status] ?? humanize(status)}
    </Badge>
  )
}
