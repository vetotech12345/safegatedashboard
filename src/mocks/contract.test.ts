// The mock must enforce the same access rules as the backend (AccessService), otherwise mock mode
// would hide authorization bugs. These tests use the mock API through the real API client.
import { beforeEach, describe, expect, it } from 'vitest'
import { residentsApi } from '@/features/residents/api'
import { visitorsApi } from '@/features/visitors/api'
import { api } from '@/services/apiClient'
import { useSocietyStore } from '@/store/societyStore'
import { DEMO, setupMockApi, signInAs } from '@/test/utils'
import type { MockDb } from './db'

let db: MockDb
const greenwood = () => db.societies.find((s) => s.code === 'GREENWOOD')!

beforeEach(() => {
  db = setupMockApi()
})

describe('tenant isolation (mock mirrors the backend)', () => {
  it('reports another society’s record as not found', async () => {
    await signInAs(DEMO.lakeviewAdmin)
    const greenwoodResident = db.residencies.find((r) => r.societyId === greenwood().id)!
    await expect(residentsApi.get(greenwoodResident.id)).rejects.toMatchObject({ status: 404, code: 'RESIDENT_NOT_FOUND' })
  })

  it('refuses an X-Society-Id the admin does not belong to', async () => {
    await signInAs(DEMO.lakeviewAdmin)
    useSocietyStore.setState({ societyId: greenwood().id })
    await expect(residentsApi.list({})).rejects.toMatchObject({ status: 403, code: 'SOCIETY_ACCESS_DENIED' })
  })

  it('only returns the selected society’s data', async () => {
    await signInAs(DEMO.multiAdmin)
    const lakeview = db.societies.find((s) => s.code === 'LAKEVIEW')!
    useSocietyStore.setState({ societyId: lakeview.id })
    const page = await residentsApi.list({ size: 100 })
    expect(page.content.length).toBeGreaterThan(0)
    expect(page.content.every((r) => db.residencies.find((x) => x.id === r.id)?.societyId === lakeview.id)).toBe(true)
  })
})

describe('business rules', () => {
  it('does not let an admin approve a visitor (resident decision only)', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const visitor = (await visitorsApi.list({ scope: 'HISTORY', size: 1 })).content[0]
    await expect(api.post(`/visitors/${visitor.id}/approve`)).rejects.toMatchObject({ status: 403 })
  })

  it('returns approval and movement as separate fields', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const inside = await visitorsApi.list({ scope: 'INSIDE', size: 5 })
    expect(inside.content.length).toBeGreaterThan(0)
    for (const v of inside.content) {
      expect(v.movementStatus).toBe('INSIDE')
      expect(v.status).toBe('CHECKED_IN')
      expect(['APPROVED']).toContain(v.approvalStatus)
    }
  })

  it('sends occupants only on flat details, like the backend', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const list = (await api.get('/flats', { params: { size: 1 } })).data
    expect(list.content[0].occupants).toBeNull()
    const detail = (await api.get(`/flats/${list.content[0].id}`)).data
    expect(Array.isArray(detail.occupants)).toBe(true)
  })
})
