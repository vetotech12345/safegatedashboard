// The pass mock must follow the proposed contract (scopes, expiry job, read-only for admins) and the backend's tenant
// rules, otherwise mock mode would hide authorization and state bugs. Through the real API modules and client.
import { beforeEach, describe, expect, it } from 'vitest'
import { gatePassesApi, kidPassesApi } from '@/features/passes/api'
import { api } from '@/services/apiClient'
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
  it('reports another society’s passes as not found', async () => {
    await signInAs(DEMO.lakeviewAdmin)
    await expect(gatePassesApi.get(db.passes.gatePasses.find((p) => p.societyId === gw())!.id)).rejects.toMatchObject({ status: 404, code: 'GATE_PASS_NOT_FOUND' })
    await expect(kidPassesApi.get(db.passes.kidPasses.find((p) => p.societyId === gw())!.id)).rejects.toMatchObject({ status: 404, code: 'KID_PASS_NOT_FOUND' })
  })

  it('refuses an X-Society-Id the admin does not belong to', async () => {
    await signInAs(DEMO.lakeviewAdmin)
    useSocietyStore.setState({ societyId: gw() })
    await expect(gatePassesApi.list({ scope: 'CURRENT' })).rejects.toMatchObject({ status: 403, code: 'SOCIETY_ACCESS_DENIED' })
    await expect(kidPassesApi.list({ scope: 'PAST' })).rejects.toMatchObject({ status: 403, code: 'SOCIETY_ACCESS_DENIED' })
  })
})

describe('scopes', () => {
  it('splits gate passes into CURRENT (ACTIVE) and PAST, covering every pass once', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const current = (await gatePassesApi.list({ scope: 'CURRENT', size: 100 })).content
    const past = (await gatePassesApi.list({ scope: 'PAST', size: 100 })).content
    expect(current.length).toBeGreaterThan(0)
    expect(current.every((p) => p.status === 'ACTIVE')).toBe(true)
    expect(past.every((p) => p.status !== 'ACTIVE')).toBe(true)
    expect(current.length + past.length).toBe(db.passes.gatePasses.filter((p) => p.societyId === gw()).length)
    expect(new Set(past.map((p) => p.status))).toEqual(new Set(['EXITED', 'REJECTED', 'CANCELLED', 'EXPIRED']))
  })

  it('lists kid passes with children out first in CURRENT (ACTIVE + EXITED)', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const current = (await kidPassesApi.list({ scope: 'CURRENT' })).content
    expect(current.length).toBeGreaterThan(0)
    expect(current.every((p) => p.status === 'ACTIVE' || p.status === 'EXITED')).toBe(true)
    const firstActive = current.findIndex((p) => p.status === 'ACTIVE')
    expect(current.slice(firstActive === -1 ? current.length : firstActive).every((p) => p.status === 'ACTIVE')).toBe(true)
    const past = (await kidPassesApi.list({ scope: 'PAST' })).content
    expect(past.every((p) => ['RETURNED', 'CANCELLED', 'EXPIRED'].includes(p.status))).toBe(true)
  })

  it('pages with the contract’s Page shape', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const first = await gatePassesApi.list({ scope: 'PAST', page: 0, size: 10 })
    const second = await gatePassesApi.list({ scope: 'PAST', page: 1, size: 10 })
    expect(first.content).toHaveLength(10)
    expect(first.totalElements).toBeGreaterThan(10)
    expect(second.number).toBe(1)
    expect(second.content.some((p) => first.content.some((q) => q.id === p.id))).toBe(false)
  })
})

describe('expiry job and read-only access', () => {
  it('expires an ACTIVE pass whose window ended unused', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const row = db.passes.gatePasses.find((p) => p.societyId === gw() && p.status === 'ACTIVE')!
    row.validUntil = new Date(Date.now() - 60_000).toISOString()
    const past = (await gatePassesApi.list({ scope: 'PAST', size: 100 })).content
    expect(past.find((p) => p.id === row.id)?.status).toBe('EXPIRED')
  })

  it('offers admins no way to act on a pass (guards and residents only)', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const pass = db.passes.gatePasses.find((p) => p.societyId === gw() && p.status === 'ACTIVE')!
    await expect(api.post(`/gate-passes/${pass.id}/allow-exit`)).rejects.toMatchObject({ status: 404 })
    await expect(api.post(`/kid-exit-passes/${db.passes.kidPasses[0].id}/exit`)).rejects.toMatchObject({ status: 404 })
  })
})
