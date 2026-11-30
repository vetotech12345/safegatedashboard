// DEVELOPMENT ONLY. Mock state for polls and society events (proposed contract, no backend yet).

import type { EventCategory } from '@/features/community/types'

export interface PollRow {
  id: string
  societyId: string
  question: string
  options: { id: string; text: string; votes: number }[]
  createdByUserId: string
  createdAt: string
  closesAt: string
  closedEarlyAt: string | null
  closedEarlyByUserId: string | null
}

export interface EventRow {
  id: string
  societyId: string
  title: string
  description: string
  category: EventCategory
  venue: string
  startsAt: string
  endsAt: string
  organizerUserId: string
  createdAt: string
  /** One RSVP per household member who answered; `people` is their head count (1–10). */
  rsvps: { userId: string; people: number }[]
  cancelledAt: string | null
  cancelledByUserId: string | null
  cancellationReason: string | null
}

export interface CommunityState {
  polls: PollRow[]
  events: EventRow[]
}

export function emptyCommunityState(): CommunityState {
  return { polls: [], events: [] }
}
