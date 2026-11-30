// The SOS mock must enforce the rules of the proposed contract (plus the proposed admin rules), otherwise mock mode
// would hide authorization and state bugs. These tests go through the real API module and client.
import { beforeEach, describe, expect, it } from 'vitest'
import { sosApi } from '@/features/sos/api'
import { OPEN_ALERT_STATUSES } from '@/features/sos/types'
import { useSocietyStore } from '@/store/societyStore'
import { DEMO, setupMockApi, signInAs } from '@/test/utils'
import type { MockDb } from './db'
import { scheduleEmergencyAlert } from './sosSeed'

let db: MockDb
const society = (code: string) => db.societies.find((s) => s.code === code)!
const gwAlert = (status: string) => db.sos.alerts.find((a) => a.societyId === society('GREENWOOD').id && a.status === status)!

beforeEach(() => {
  db = setupMockApi()
})

describe('SOS seed integrity', () => {
  it('never has two open alerts for one flat', () => {
    const open = db.sos.alerts.filter((a) => OPEN_ALERT_STATUSES.includes(a.status))
    expect(new Set(open.map((a) => a.flatId)).size).toBe(open.length)
  })
})

describe('tenant isolation', () => {
  it('reports another society’s alert as not found', async () => {
    await signInAs(DEMO.lakeviewAdmin)
    await expect(sosApi.get(gwAlert('RAISED').id)).rejects.toMatchObject({ status: 404, code: 'EMERGENCY_ALERT_NOT_FOUND' })
    await expect(sosApi.acknowledge(gwAlert('RAISED').id)).rejects.toMatchObject({ status: 404 })
  })

  it('refuses an X-Society-Id the admin does not belong to', async () => {
    await signInAs(DEMO.lakeviewAdmin)
    useSocietyStore.setState({ societyId: society('GREENWOOD').id })
    await expect(sosApi.list({ active: true })).rejects.toMatchObject({ status: 403, code: 'SOCIETY_ACCESS_DENIED' })
  })

  it('lists only the selected society’s open alerts, newest first', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const page = await sosApi.list({ active: true })
    expect(page.content.length).toBeGreaterThan(0)
    expect(page.content.every((a) => OPEN_ALERT_STATUSES.includes(a.status))).toBe(true)
    expect(page.content.every((a) => db.sos.alerts.find((x) => x.id === a.id)?.societyId === society('GREENWOOD').id)).toBe(true)
    const times = page.content.map((a) => a.raisedAt)
    expect([...times].sort().reverse()).toEqual(times)
    const closed = await sosApi.list({ active: false })
    expect(closed.content.every((a) => a.status === 'RESOLVED' || a.status === 'CANCELLED')).toBe(true)
  })
})

describe('acknowledge', () => {
  it('records who acknowledged and when, once', async () => {
    const admin = await signInAs(DEMO.greenwoodAdmin)
    const raised = gwAlert('RAISED')
    const after = await sosApi.acknowledge(raised.id)
    expect(after.status).toBe('ACKNOWLEDGED')
    expect(after.acknowledgedBy).toEqual({ name: admin.name, mobile: admin.mobile })
    expect(Date.parse(after.acknowledgedAt!)).toBeGreaterThan(Date.now() - 5000)
    await expect(sosApi.acknowledge(raised.id)).rejects.toMatchObject({ status: 409, code: 'ALERT_ALREADY_ACKNOWLEDGED' })
  })
})

describe('resolve', () => {
  it('requires a note, closes the alert and refuses to resolve it twice', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const open = gwAlert('ACKNOWLEDGED')
    await expect(sosApi.resolve(open.id, { note: '  ' })).rejects.toMatchObject({ status: 400, code: 'VALIDATION_FAILED', fieldErrors: { note: expect.any(String) } })
    const resolved = await sosApi.resolve(open.id, { note: 'Lift technician freed the resident' })
    expect(resolved).toMatchObject({ status: 'RESOLVED', closingNote: 'Lift technician freed the resident' })
    expect(resolved.closedAt).not.toBeNull()
    expect((await sosApi.list({ active: true })).content.some((a) => a.id === open.id)).toBe(false)
    await expect(sosApi.resolve(open.id, { note: 'again' })).rejects.toMatchObject({ status: 409, code: 'ALERT_CLOSED' })
  })
})

describe('arrival scenario', () => {
  it('raises a scheduled alert on the first call after it is due and notifies the society admins', async () => {
    const admin = await signInAs(DEMO.greenwoodAdmin)
    const before = (await sosApi.list({ active: true })).content
    scheduleEmergencyAlert(db, { societyId: society('GREENWOOD').id, afterMs: 0, category: 'FIRE' })
    const after = (await sosApi.list({ active: true })).content
    expect(after.length).toBe(before.length + 1)
    const fresh = after.find((a) => !before.some((b) => b.id === a.id))!
    expect(fresh).toMatchObject({ status: 'RAISED', category: 'FIRE' })
    expect(before.some((b) => b.flat.id === fresh.flat.id)).toBe(false)
    expect(db.notifications.some((n) => n.userId === admin.id && n.type === 'EMERGENCY_ALERT' && n.referenceId === fresh.id)).toBe(true)
  })
})
