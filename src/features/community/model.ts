import type { CommunityItem, CommunityList, CommunityView, EventPage, EventScope, PollPage, PollScope, SocietyEvent, Poll } from './types'

export const VIEW_SCOPE: Record<Exclude<CommunityView, 'ALL'>, { kind: 'poll'; scope: PollScope } | { kind: 'event'; scope: EventScope }> = {
  ACTIVE_POLLS: { kind: 'poll', scope: 'OPEN' },
  CLOSED_POLLS: { kind: 'poll', scope: 'CLOSED' },
  UPCOMING_EVENTS: { kind: 'event', scope: 'UPCOMING' },
  PAST_EVENTS: { kind: 'event', scope: 'PAST' },
}

export const pollItem = (poll: Poll, scope: PollScope): CommunityItem => ({ kind: 'poll', id: `poll:${poll.id}`, scope, poll })
export const eventItem = (event: SocietyEvent, scope: EventScope): CommunityItem => ({ kind: 'event', id: `event:${event.id}`, scope, event })

export function fromPollPage(page: PollPage, scope: PollScope): CommunityList {
  return { items: page.content.map((p) => pollItem(p, scope)), totalElements: page.totalElements, totalPages: page.totalPages, clientPaged: false, complete: true }
}

export function fromEventPage(page: EventPage, scope: EventScope): CommunityList {
  return { items: page.content.map((e) => eventItem(e, scope)), totalElements: page.totalElements, totalPages: page.totalPages, clientPaged: false, complete: true }
}

const createdAt = (item: CommunityItem) => (item.kind === 'poll' ? item.poll.createdAt : item.event.createdAt)

/** Combined list: newest first by creation, so fresh posts are on top for moderation. */
export function mergeItems(items: CommunityItem[]): CommunityItem[] {
  return [...items].sort((a, b) => createdAt(b).localeCompare(createdAt(a)))
}

/** Row state from the backend scope plus the record's own flags (no client clock involved). */
export function itemStatus(item: CommunityItem): 'OPEN' | 'CLOSED' | 'UPCOMING' | 'PAST' | 'CANCELLED' {
  if (item.kind === 'poll') return item.scope === 'OPEN' && !item.poll.closedEarlyAt ? 'OPEN' : 'CLOSED'
  if (item.event.cancelled) return 'CANCELLED'
  return item.scope
}

export const totalVotes = (poll: Poll) => poll.options.reduce((sum, o) => sum + o.votes, 0)

/** Whole-number share of the votes, e.g. 18 of 24 → 75. */
export function votePercent(votes: number, total: number): number {
  return total ? Math.round((votes / total) * 100) : 0
}

/** Optimistic "closed early": the poll shows as closed in every cached view until the server answers. */
export function markPollClosed(list: CommunityList, pollId: string, by: { id: string; name: string }, at: string): CommunityList {
  return {
    ...list,
    items: list.items.map((item) => (item.kind === 'poll' && item.poll.id === pollId && !item.poll.closedEarlyAt ? { ...item, poll: { ...item.poll, closedEarlyAt: at, closedEarlyBy: by } } : item)),
  }
}
