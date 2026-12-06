import type { TimelineEvent } from '@/types/api'
import { cn } from '@/utils/cn'
import { formatDateTime } from '@/utils/format'
import { statusTone } from './statusTone'

const dotTones = {
  neutral: 'bg-muted-foreground',
  primary: 'bg-primary',
  accent: 'bg-accent',
  info: 'bg-sky-500',
  success: 'bg-success',
  warning: 'bg-warning',
  danger: 'bg-danger',
}

/** Immutable status history from the backend (`history[]`), oldest first. Server timestamps. */
export function Timeline({ events, emptyText = 'No history yet.' }: { events: TimelineEvent[]; emptyText?: string }) {
  if (!events.length) return <p className="text-sm text-muted-foreground">{emptyText}</p>
  return (
    <ol className="relative space-y-5 border-l border-border pl-5">
      {events.map((event, i) => (
        <li key={`${event.at}-${i}`} className="relative">
          <span
            className={cn(
              'absolute -left-[25px] top-1 size-2.5 rounded-full ring-4 ring-surface',
              dotTones[statusTone(event.status)],
            )}
            aria-hidden
          />
          <p className="font-medium text-heading">{event.title}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            <time dateTime={event.at}>{formatDateTime(event.at)}</time>
            {event.actor && <> · {event.actor}</>}
          </p>
          {event.description && <p className="mt-1 text-sm text-foreground">{event.description}</p>}
        </li>
      ))}
    </ol>
  )
}
