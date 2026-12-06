// DEVELOPMENT ONLY. Mock of the PROPOSED polls and events API (Flutter docs/API_INTEGRATION.md § Polls, § Events),
// admin side. The resident contract lets only the creator close a poll and only the organizer cancel an event (and
// cancel has no body); admin close / cancel with a required reason is a proposal (docs/MISSING_BACKEND_APIS.md #15).

import type { Poll, SocietyEvent } from '@/features/community/types'
import type { EventRow, PollRow } from '../communityDb'
import { adminContext, audit, inScope, notify, userName } from '../context'
import type { MockDb } from '../db'
import { bodyOf, fail, paginate, pageParams, route } from '../http'
import { trimToNull, Validator } from '../validate'

const POLL_NOT_FOUND: [string, string] = ['POLL_NOT_FOUND', 'This poll no longer exists.']
const EVENT_NOT_FOUND: [string, string] = ['EVENT_NOT_FOUND', 'This event no longer exists.']

const ref = (db: MockDb, userId: string | null) => (userId ? { id: userId, name: userName(db, userId) ?? 'Resident' } : null)

const pollOpen = (p: PollRow, now: number) => !p.closedEarlyAt && Date.parse(p.closesAt) > now
const closedAt = (p: PollRow) => p.closedEarlyAt ?? p.closesAt

function toPoll(db: MockDb, p: PollRow): Poll {
  return {
    id: p.id,
    question: p.question,
    options: p.options.map((o) => ({ ...o })),
    createdBy: ref(db, p.createdByUserId)!,
    createdAt: p.createdAt,
    closesAt: p.closesAt,
    closedEarlyAt: p.closedEarlyAt,
    closedEarlyBy: ref(db, p.closedEarlyByUserId),
    myOptionId: null,
  }
}

function toEvent(db: MockDb, e: EventRow): SocietyEvent {
  return {
    id: e.id,
    title: e.title,
    description: e.description,
    category: e.category,
    venue: e.venue,
    startsAt: e.startsAt,
    endsAt: e.endsAt,
    organizer: ref(db, e.organizerUserId)!,
    createdAt: e.createdAt,
    cancelled: !!e.cancelledAt,
    goingCount: e.rsvps.reduce((sum, r) => sum + r.people, 0),
    rsvpCount: e.rsvps.length,
    cancelledAt: e.cancelledAt,
    cancelledBy: ref(db, e.cancelledByUserId),
    cancellationReason: e.cancellationReason,
    myPeople: null,
  }
}

// ---------------------------------------------------------------- polls

route('GET', '/polls', ({ req, db }) => {
  const { societyId } = adminContext(db, req)
  const { page, size } = pageParams(req)
  const now = Date.now()
  const scope = req.query.scope ?? 'OPEN'
  if (scope !== 'OPEN' && scope !== 'CLOSED') throw fail.validation([{ field: 'scope', message: 'scope must be OPEN or CLOSED' }])
  const mine = db.community.polls.filter((p) => p.societyId === societyId)
  const rows =
    scope === 'OPEN'
      ? mine.filter((p) => pollOpen(p, now)).sort((a, b) => a.closesAt.localeCompare(b.closesAt)) // closing soonest first
      : mine.filter((p) => !pollOpen(p, now)).sort((a, b) => closedAt(b).localeCompare(closedAt(a))) // most recent first
  const result = paginate(rows, page, size)
  return { ...result, content: result.content.map((p) => toPoll(db, p)) }
})

route('GET', '/polls/:id', ({ req, db }) => {
  const { societyId } = adminContext(db, req)
  return toPoll(db, inScope(db.community.polls.find((p) => p.id === req.params.id), societyId, POLL_NOT_FOUND))
})

route('POST', '/polls/:id/close', ({ req, db }) => {
  const { user, societyId } = adminContext(db, req)
  const p = inScope(db.community.polls.find((x) => x.id === req.params.id), societyId, POLL_NOT_FOUND)
  if (!pollOpen(p, Date.now())) throw fail.conflict('POLL_CLOSED', 'This poll is already closed.')
  p.closedEarlyAt = new Date().toISOString()
  p.closedEarlyByUserId = user.id
  notify(db, [p.createdByUserId], 'POLL', 'Your poll was closed by the society office', p.question, 'POLL', p.id)
  audit(db, societyId, user, 'POLL_CLOSED_EARLY', 'POLL', p.id, `Closed poll early: ${p.question}`)
  return toPoll(db, p)
})

// ---------------------------------------------------------------- events

route('GET', '/events', ({ req, db }) => {
  const { societyId } = adminContext(db, req)
  const { page, size } = pageParams(req)
  const now = Date.now()
  const scope = req.query.scope ?? 'UPCOMING'
  if (scope !== 'UPCOMING' && scope !== 'PAST') throw fail.validation([{ field: 'scope', message: 'scope must be UPCOMING or PAST' }])
  const mine = db.community.events.filter((e) => e.societyId === societyId)
  const rows =
    scope === 'UPCOMING'
      ? mine.filter((e) => Date.parse(e.endsAt) > now).sort((a, b) => a.startsAt.localeCompare(b.startsAt)) // soonest first
      : mine.filter((e) => Date.parse(e.endsAt) <= now).sort((a, b) => b.startsAt.localeCompare(a.startsAt)) // most recent first
  const result = paginate(rows, page, size)
  return { ...result, content: result.content.map((e) => toEvent(db, e)) }
})

route('GET', '/events/:id', ({ req, db }) => {
  const { societyId } = adminContext(db, req)
  return toEvent(db, inScope(db.community.events.find((e) => e.id === req.params.id), societyId, EVENT_NOT_FOUND))
})

route('POST', '/events/:id/cancel', ({ req, db }) => {
  const { user, societyId } = adminContext(db, req)
  const e = inScope(db.community.events.find((x) => x.id === req.params.id), societyId, EVENT_NOT_FOUND)
  const body = bodyOf<{ reason: string }>(req)
  new Validator().required(trimToNull(body.reason), 'reason', 'Give a reason for residents').maxLength(body.reason, 200, 'reason').done()
  if (e.cancelledAt) throw fail.conflict('EVENT_CANCELLED', 'This event is already cancelled.')
  if (Date.parse(e.endsAt) <= Date.now()) throw fail.conflict('EVENT_OVER', 'This event is over and can no longer be cancelled.')
  e.cancelledAt = new Date().toISOString()
  e.cancelledByUserId = user.id
  e.cancellationReason = trimToNull(body.reason)
  notify(db, [e.organizerUserId, ...e.rsvps.map((r) => r.userId)], 'EVENT', `${e.title} is cancelled`, e.cancellationReason ?? '', 'EVENT', e.id)
  audit(db, societyId, user, 'EVENT_CANCELLED', 'EVENT', e.id, `Cancelled event: ${e.title}`)
  return toEvent(db, e)
})
