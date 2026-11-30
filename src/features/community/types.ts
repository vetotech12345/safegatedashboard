import type { Instant, Page, PageQuery, UserRef, UUID } from '@/types/api'

/**
 * Polls and society events. Mirrors the PROPOSED contract in the Flutter app
 * (mygateappflutter docs/API_INTEGRATION.md § Polls, § Events). The backend has none of it yet.
 * Fields and rules marked "admin proposal" are additions the dashboard needs (docs/MISSING_BACKEND_APIS.md #15).
 */

export interface PollOption {
  id: string
  text: string
  votes: number
}

export interface Poll {
  id: UUID
  question: string
  options: PollOption[]
  createdBy: UserRef
  createdAt: Instant
  closesAt: Instant
  /** Set when the poll was closed before `closesAt`. */
  closedEarlyAt: Instant | null
  /** Admin proposal: who closed it early (the resident contract only has the creator closing). */
  closedEarlyBy: UserRef | null
  /** The caller's vote; always null for admins (they do not vote). */
  myOptionId: string | null
}

export type PollScope = 'OPEN' | 'CLOSED'

export type EventCategory = 'FESTIVAL' | 'MEETING' | 'SPORTS' | 'KIDS' | 'WORKSHOP' | 'OTHER'

export interface SocietyEvent {
  id: UUID
  title: string
  description: string
  category: EventCategory
  venue: string
  startsAt: Instant
  endsAt: Instant
  organizer: UserRef
  createdAt: Instant
  cancelled: boolean
  /** Head count of everyone going (sum of RSVP `people`). */
  goingCount: number
  /** Admin proposal: number of households that RSVP'd (goingCount counts people). */
  rsvpCount: number
  /** Admin proposal: cancellation details. */
  cancelledAt: Instant | null
  cancelledBy: UserRef | null
  cancellationReason: string | null
  /** The caller's head count; always null for admins. */
  myPeople: number | null
}

export type EventScope = 'UPCOMING' | 'PAST'

export interface PollListQuery extends PageQuery {
  scope: PollScope
}

export interface EventListQuery extends PageQuery {
  scope: EventScope
}

/** Admin proposal: the resident contract's cancel has no body. */
export interface CancelEventRequest {
  reason: string
}

// ---------------------------------------------------------------- dashboard view model

/** Moderation views. Each one is exactly one backend scope, except ALL which combines the four. */
export type CommunityView = 'ALL' | 'ACTIVE_POLLS' | 'CLOSED_POLLS' | 'UPCOMING_EVENTS' | 'PAST_EVENTS'

/** One row of the combined list. `scope` is the backend scope the item was listed under (no client clock). */
export type CommunityItem =
  | { kind: 'poll'; id: string; scope: PollScope; poll: Poll }
  | { kind: 'event'; id: string; scope: EventScope; event: SocietyEvent }

export interface CommunityList {
  items: CommunityItem[]
  totalElements: number
  totalPages: number
  /** True for ALL: every item was loaded and the page is cut in the browser. */
  clientPaged: boolean
  /** False when ALL hit its page cap and not every item could be loaded. */
  complete: boolean
}

export type PollPage = Page<Poll>
export type EventPage = Page<SocietyEvent>
