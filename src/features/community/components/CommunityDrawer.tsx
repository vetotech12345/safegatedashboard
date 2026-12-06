import { DetailList } from '@/components/feedback/DetailList'
import { StatusBadge } from '@/components/feedback/StatusBadge'
import { Badge } from '@/components/ui/badge'
import { Dialog, SheetContent } from '@/components/ui/dialog'
import { labelOf } from '@/types/labels'
import { formatDateTime } from '@/utils/format'
import { COMMUNITY_STATUS_LABELS, EVENT_CATEGORY_LABELS } from '../labels'
import { itemStatus, totalVotes, votePercent } from '../model'
import type { CommunityItem, Poll, SocietyEvent } from '../types'

/** Read-only detail panel for a poll or an event. */
export function CommunityDrawer({ item, onOpenChange }: { item: CommunityItem | null; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={!!item} onOpenChange={onOpenChange}>
      {item && (
        <SheetContent
          title={item.kind === 'poll' ? 'Poll details' : 'Event details'}
          description={item.kind === 'poll' ? 'Results and dates of this poll' : 'Dates, venue and attendance of this event'}
          className="w-[min(28rem,92vw)]"
        >
          <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={item.kind === 'poll' ? 'accent' : 'primary'}>{item.kind === 'poll' ? 'Poll' : 'Event'}</Badge>
              <StatusBadge status={itemStatus(item)} labels={COMMUNITY_STATUS_LABELS} />
            </div>
            {item.kind === 'poll' ? <PollDetails poll={item.poll} /> : <EventDetails event={item.event} />}
          </div>
        </SheetContent>
      )}
    </Dialog>
  )
}

function PollDetails({ poll }: { poll: Poll }) {
  const total = totalVotes(poll)
  return (
    <>
      <h2 className="text-lg font-semibold text-heading">{poll.question}</h2>
      <section aria-label="Results">
        <p className="mb-2 text-sm text-muted-foreground">{total === 1 ? '1 vote' : `${total} votes`}</p>
        <ul className="space-y-3">
          {poll.options.map((o) => {
            const pct = votePercent(o.votes, total)
            return (
              <li key={o.id}>
                <div className="flex justify-between gap-3 text-sm">
                  <span className="text-heading">{o.text}</span>
                  <span className="tabular-nums text-muted-foreground">{o.votes} · {pct}%</span>
                </div>
                <div className="mt-1 h-2 rounded-full bg-chart-track" role="presentation">
                  <div className="h-2 rounded-full bg-primary" style={{ width: `${pct}%` }} />
                </div>
              </li>
            )
          })}
        </ul>
      </section>
      <DetailList
        columns={1}
        items={[
          { label: 'Created by', value: poll.createdBy.name },
          { label: 'Created', value: formatDateTime(poll.createdAt) },
          { label: poll.closedEarlyAt ? 'Was due to close' : 'Closes', value: formatDateTime(poll.closesAt) },
          ...(poll.closedEarlyAt
            ? [{ label: 'Closed early', value: `${formatDateTime(poll.closedEarlyAt)}${poll.closedEarlyBy ? ` by ${poll.closedEarlyBy.name}` : ''}` }]
            : []),
        ]}
      />
    </>
  )
}

function EventDetails({ event }: { event: SocietyEvent }) {
  return (
    <>
      <h2 className="text-lg font-semibold text-heading">{event.title}</h2>
      {event.description && <p className="whitespace-pre-line text-sm text-foreground">{event.description}</p>}
      <DetailList
        columns={1}
        items={[
          { label: 'Category', value: labelOf(EVENT_CATEGORY_LABELS, event.category) },
          { label: 'Venue', value: event.venue },
          { label: 'Starts', value: formatDateTime(event.startsAt) },
          { label: 'Ends', value: formatDateTime(event.endsAt) },
          { label: 'Organizer', value: event.organizer.name },
          { label: 'Going', value: `${event.goingCount} ${event.goingCount === 1 ? 'person' : 'people'} from ${event.rsvpCount} ${event.rsvpCount === 1 ? 'household' : 'households'}` },
          ...(event.cancelled
            ? [
                { label: 'Cancelled', value: `${formatDateTime(event.cancelledAt)}${event.cancelledBy ? ` by ${event.cancelledBy.name}` : ''}` },
                { label: 'Reason', value: event.cancellationReason ?? '—' },
              ]
            : []),
        ]}
      />
    </>
  )
}
