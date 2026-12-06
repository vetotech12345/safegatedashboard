import type { CommunityView } from './types'

export const EVENT_CATEGORY_LABELS: Record<string, string> = {
  FESTIVAL: 'Festival',
  MEETING: 'Meeting',
  SPORTS: 'Sports',
  KIDS: 'Kids',
  WORKSHOP: 'Workshop',
  OTHER: 'Other',
}

/** Badge text per row state (keys are also used for the badge tone). */
export const COMMUNITY_STATUS_LABELS: Record<string, string> = {
  OPEN: 'Open',
  CLOSED: 'Closed',
  UPCOMING: 'Upcoming',
  PAST: 'Past',
  CANCELLED: 'Cancelled',
}

export const COMMUNITY_VIEWS: { id: CommunityView; label: string }[] = [
  { id: 'ALL', label: 'All' },
  { id: 'ACTIVE_POLLS', label: 'Active polls' },
  { id: 'CLOSED_POLLS', label: 'Closed polls' },
  { id: 'UPCOMING_EVENTS', label: 'Upcoming events' },
  { id: 'PAST_EVENTS', label: 'Past events' },
]
