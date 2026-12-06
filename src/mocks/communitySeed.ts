// DEVELOPMENT ONLY. Fictional polls and events. Greenwood gets every state the moderation screen shows (open, closed,
// closed early, upcoming, cancelled, past); Lakeview one of each (tenant isolation); other societies none (empty state).
// Times are relative to the seed time, so "open" and "upcoming" stay true for days.

import type { EventCategory } from '@/features/community/types'
import type { EventRow, PollRow } from './communityDb'
import type { MockDb } from './db'
import { createRandom } from './prng'

const HOUR = 3_600_000
const DAY = 24 * HOUR

export function seedCommunity(db: MockDb, now: Date) {
  const rnd = createRandom(20261201)
  const nowMs = now.getTime()
  const at = (offsetMs: number) => new Date(nowMs + offsetMs).toISOString()

  for (const code of ['GREENWOOD', 'LAKEVIEW']) {
    const society = db.societies.find((s) => s.code === code)
    if (!society) continue
    const residents = db.residencies.filter((r) => r.societyId === society.id && r.status === 'ACTIVE').map((r) => r.userId)
    if (!residents.length) continue
    const resident = (i: number) => residents[i % residents.length]
    const full = code === 'GREENWOOD'

    const poll = (question: string, options: [string, number][], createdDaysAgo: number, closesInMs: number, closedEarly?: { agoMs: number; byAdmin: boolean }, by = 0): PollRow => ({
      id: rnd.uuid(),
      societyId: society.id,
      question,
      options: options.map(([text, votes], i) => ({ id: `o${i + 1}`, text, votes })),
      createdByUserId: resident(by),
      createdAt: at(-createdDaysAgo * DAY),
      closesAt: at(closesInMs),
      closedEarlyAt: closedEarly ? at(-closedEarly.agoMs) : null,
      closedEarlyByUserId: closedEarly ? (closedEarly.byAdmin ? db.memberships.find((m) => m.societyId === society.id && m.role === 'SOCIETY_ADMIN')?.userId ?? null : resident(by)) : null,
    })

    const event = (title: string, category: EventCategory, venue: string, startsInMs: number, hours: number, going: number[], createdDaysAgo: number, cancelled?: string, by = 1): EventRow => ({
      id: rnd.uuid(),
      societyId: society.id,
      title,
      description: `${title} for all residents. Details from the organizer in the app.`,
      category,
      venue,
      startsAt: at(startsInMs),
      endsAt: at(startsInMs + hours * HOUR),
      organizerUserId: resident(by),
      createdAt: at(-createdDaysAgo * DAY),
      rsvps: going.map((people, i) => ({ userId: resident(by + i), people })),
      cancelledAt: cancelled ? at(-2 * HOUR) : null,
      cancelledByUserId: cancelled ? resident(by) : null,
      cancellationReason: cancelled ?? null,
    })

    db.community.polls.push(poll('Should we install EV chargers in the basement parking?', [['Yes', 18], ['No', 4], ['Need more details', 3]], 2, 5 * DAY, undefined, 2))
    if (full) {
      db.community.polls.push(
        poll('Preferred time for the monthly society meeting?', [['Saturday 6 pm', 9], ['Sunday 11 am', 14]], 1, 2 * DAY, undefined, 5),
        poll('Repaint the clubhouse this year?', [['Yes', 22], ['No', 7]], 20, -6 * DAY, undefined, 8),
        poll('Allow pets in the garden area?', [['Yes', 11], ['No', 12], ['Only on a leash', 9]], 9, 3 * DAY, { agoMs: 1 * DAY, byAdmin: true }, 3),
      )
    }

    db.community.events.push(event('Diwali celebration', 'FESTIVAL', 'Clubhouse lawn', 6 * DAY, 4, [4, 3, 2, 5, 1], 4))
    if (full) {
      db.community.events.push(
        event('Kids drawing workshop', 'KIDS', 'Activity room', 2 * DAY, 2, [2, 1, 2], 3, undefined, 6),
        event('Cricket match: Tower A vs Tower B', 'SPORTS', 'Society ground', 4 * DAY, 3, [1, 1], 5, 'Ground is being re-turfed that week', 9),
        event('Annual general meeting', 'MEETING', 'Clubhouse hall', -10 * DAY, 2, [1, 1, 1, 2, 1, 1], 25, undefined, 4),
      )
    }
  }
}
