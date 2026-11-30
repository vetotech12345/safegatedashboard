// The polls & events mock must enforce the proposed contract's scopes and the proposed admin rules, otherwise mock
// mode would hide authorization and state bugs. These tests go through the real API modules and client.
import { beforeEach, describe, expect, it } from 'vitest'
import { eventsApi, pollsApi } from '@/features/community/api'
import { useSocietyStore } from '@/store/societyStore'
import { DEMO, setupMockApi, signInAs } from '@/test/utils'
import type { MockDb } from './db'

let db: MockDb
const society = (code: string) => db.societies.find((s) => s.code === code)!
const gw = () => society('GREENWOOD').id

beforeEach(() => {
  db = setupMockApi()
})

describe('tenant isolation', () => {
  it('reports another society’s poll and event as not found', async () => {
    await signInAs(DEMO.lakeviewAdmin)
    const poll = db.community.polls.find((p) => p.societyId === gw())!
    const event = db.community.events.find((e) => e.societyId === gw())!
    await expect(pollsApi.get(poll.id)).rejects.toMatchObject({ status: 404, code: 'POLL_NOT_FOUND' })
    await expect(pollsApi.close(poll.id)).rejects.toMatchObject({ status: 404 })
    await expect(eventsApi.cancel(event.id, { reason: 'Test' })).rejects.toMatchObject({ status: 404, code: 'EVENT_NOT_FOUND' })
  })

  it('refuses an X-Society-Id the admin does not belong to', async () => {
    await signInAs(DEMO.lakeviewAdmin)
    useSocietyStore.setState({ societyId: gw() })
    await expect(pollsApi.list({ scope: 'OPEN' })).rejects.toMatchObject({ status: 403, code: 'SOCIETY_ACCESS_DENIED' })
    await expect(eventsApi.list({ scope: 'UPCOMING' })).rejects.toMatchObject({ status: 403, code: 'SOCIETY_ACCESS_DENIED' })
  })
})

describe('poll scopes and close', () => {
  it('splits polls into OPEN (closing soonest first) and CLOSED (most recent first)', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const open = (await pollsApi.list({ scope: 'OPEN' })).content
    const closed = (await pollsApi.list({ scope: 'CLOSED' })).content
    expect(open.length).toBeGreaterThan(0)
    expect(closed.length).toBeGreaterThan(0)
    expect(open.every((p) => !p.closedEarlyAt && Date.parse(p.closesAt) > Date.now())).toBe(true)
    expect(open.map((p) => p.closesAt)).toEqual([...open.map((p) => p.closesAt)].sort())
    expect(closed.every((p) => p.closedEarlyAt || Date.parse(p.closesAt) <= Date.now())).toBe(true)
    expect(open.length + closed.length).toBe(db.community.polls.filter((p) => p.societyId === gw()).length)
    for (const p of open) expect(p.options.every((o) => Number.isInteger(o.votes) && o.votes >= 0)).toBe(true)
  })

  it('lets an admin close an open poll early once', async () => {
    const admin = await signInAs(DEMO.greenwoodAdmin)
    const [poll] = (await pollsApi.list({ scope: 'OPEN' })).content
    const closed = await pollsApi.close(poll.id)
    expect(closed.closedEarlyAt).not.toBeNull()
    expect(closed.closedEarlyBy).toEqual({ id: admin.id, name: admin.name })
    expect(closed.options).toEqual(poll.options) // results are frozen, not reset
    expect((await pollsApi.list({ scope: 'CLOSED' })).content.some((p) => p.id === poll.id)).toBe(true)
    await expect(pollsApi.close(poll.id)).rejects.toMatchObject({ status: 409, code: 'POLL_CLOSED' })
  })
})

describe('event scopes and cancel', () => {
  it('splits events into UPCOMING (not ended, soonest first) and PAST', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const upcoming = (await eventsApi.list({ scope: 'UPCOMING' })).content
    const past = (await eventsApi.list({ scope: 'PAST' })).content
    expect(upcoming.every((e) => Date.parse(e.endsAt) > Date.now())).toBe(true)
    expect(upcoming.map((e) => e.startsAt)).toEqual([...upcoming.map((e) => e.startsAt)].sort())
    expect(past.length).toBeGreaterThan(0)
    expect(past.every((e) => Date.parse(e.endsAt) <= Date.now())).toBe(true)
    const row = db.community.events.find((e) => e.id === upcoming[0].id)!
    expect(upcoming[0].goingCount).toBe(row.rsvps.reduce((s, r) => s + r.people, 0))
    expect(upcoming[0].rsvpCount).toBe(row.rsvps.length)
  })

  it('needs a reason, cancels an upcoming event once and refuses past events', async () => {
    const admin = await signInAs(DEMO.greenwoodAdmin)
    const target = (await eventsApi.list({ scope: 'UPCOMING' })).content.find((e) => !e.cancelled)!
    await expect(eventsApi.cancel(target.id, { reason: ' ' })).rejects.toMatchObject({ status: 400, code: 'VALIDATION_FAILED', fieldErrors: { reason: expect.any(String) } })
    const cancelled = await eventsApi.cancel(target.id, { reason: 'Clubhouse booked for repairs' })
    expect(cancelled).toMatchObject({ cancelled: true, cancellationReason: 'Clubhouse booked for repairs', cancelledBy: { id: admin.id, name: admin.name } })
    await expect(eventsApi.cancel(target.id, { reason: 'Again' })).rejects.toMatchObject({ status: 409, code: 'EVENT_CANCELLED' })
    const [past] = (await eventsApi.list({ scope: 'PAST' })).content
    await expect(eventsApi.cancel(past.id, { reason: 'Too late' })).rejects.toMatchObject({ status: 409, code: 'EVENT_OVER' })
  })

  it('tells the organizer and everyone who RSVP’d', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const row = db.community.events.find((e) => e.societyId === gw() && !e.cancelledAt && Date.parse(e.endsAt) > Date.now())!
    await eventsApi.cancel(row.id, { reason: 'Rain forecast' })
    const told = new Set(db.notifications.filter((n) => n.referenceId === row.id && n.type === 'EVENT').map((n) => n.userId))
    expect(told).toEqual(new Set([row.organizerUserId, ...row.rsvps.map((r) => r.userId)]))
  })
})
