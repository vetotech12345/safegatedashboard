// The parking mock must enforce the backend's rules (ParkingAccess, allocation conflicts, server-side amounts),
// otherwise mock mode would hide authorization and integrity bugs. These tests go through the real API modules.
import { beforeEach, describe, expect, it } from 'vitest'
import { parkingApi, vehiclesApi } from '@/features/parking/api'
import { api } from '@/services/apiClient'
import { useSocietyStore } from '@/store/societyStore'
import { DEMO, setupMockApi, signInAs } from '@/test/utils'
import type { MockDb } from './db'
import { slotState } from './parkingModel'

let db: MockDb
const society = (code: string) => db.societies.find((s) => s.code === code)!

beforeEach(() => {
  db = setupMockApi()
})

describe('parking seed integrity', () => {
  it('never parks two active sessions in one slot and only allocates suitable, in-service slots', () => {
    const active = db.parking.sessions.filter((s) => s.status === 'ACTIVE' && s.slotId)
    expect(new Set(active.map((s) => s.slotId)).size).toBe(active.length)
    for (const a of db.parking.allocations.filter((x) => x.status === 'ACTIVE')) {
      const slot = db.parking.slots.find((s) => s.id === a.slotId)!
      expect(slot.operationalStatus).toBe('ACTIVE')
      const vehicle = db.parking.vehicles.find((v) => v.id === a.vehicleId)
      if (vehicle) expect(vehicle.registrationStatus).toBe('APPROVED')
    }
  })

  it('keeps allocated and occupied as separate facts', () => {
    const states = db.parking.slots.filter((s) => s.societyId === society('GREENWOOD').id).map((s) => slotState(db, s))
    expect(states.some((s) => s.allocated && !s.occupied)).toBe(true)
    expect(states.some((s) => s.occupied && !s.allocated)).toBe(true)
  })
})

describe('tenant isolation', () => {
  it('reports another society’s vehicle and slot as not found', async () => {
    await signInAs(DEMO.lakeviewAdmin)
    const gwVehicle = db.parking.vehicles.find((v) => v.societyId === society('GREENWOOD').id)!
    const gwSlot = db.parking.slots.find((s) => s.societyId === society('GREENWOOD').id)!
    await expect(vehiclesApi.get(gwVehicle.id)).rejects.toMatchObject({ status: 404, code: 'VEHICLE_NOT_FOUND' })
    await expect(parkingApi.slot(gwSlot.id)).rejects.toMatchObject({ status: 404, code: 'PARKING_SLOT_NOT_FOUND' })
  })

  it('refuses parking settings and reports of a society the admin does not administer', async () => {
    await signInAs(DEMO.lakeviewAdmin)
    await expect(parkingApi.settings(society('GREENWOOD').id)).rejects.toMatchObject({ status: 403, code: 'SOCIETY_ACCESS_DENIED' })
    useSocietyStore.setState({ societyId: society('GREENWOOD').id })
    await expect(parkingApi.overview()).rejects.toMatchObject({ status: 403, code: 'SOCIETY_ACCESS_DENIED' })
  })

  it('lists only the selected society’s vehicles and never mixes revenue', async () => {
    await signInAs(DEMO.multiAdmin)
    useSocietyStore.setState({ societyId: society('LAKEVIEW').id })
    const page = await vehiclesApi.list({ size: 100 })
    expect(page.content.length).toBeGreaterThan(0)
    expect(page.content.every((v) => v.society.id === society('LAKEVIEW').id)).toBe(true)
    const revenue = await parkingApi.revenueReport({})
    expect(revenue.collected.amount).toBe('0.00')
  })
})

describe('allocation rules', () => {
  it('returns 409 ALLOCATION_CONFLICT for an allocated slot and SLOT_OUT_OF_SERVICE for a blocked one', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const gw = society('GREENWOOD').id
    const taken = db.parking.allocations.find((a) => a.societyId === gw && a.status === 'ACTIVE' && a.allocationType === 'PERMANENT')!
    const flatId = taken.flatId!
    await expect(parkingApi.createAllocation({ slotId: taken.slotId, allocationType: 'PERMANENT', flatId })).rejects.toMatchObject({ status: 409, code: 'ALLOCATION_CONFLICT' })
    const blocked = db.parking.slots.find((s) => s.societyId === gw && s.operationalStatus === 'OUT_OF_SERVICE' && s.usage === 'RESIDENT')!
    await expect(parkingApi.createAllocation({ slotId: blocked.id, allocationType: 'PERMANENT', flatId })).rejects.toMatchObject({ status: 409, code: 'SLOT_OUT_OF_SERVICE' })
  })

  it('refuses a resident allocation on a visitor slot (usage)', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const gw = society('GREENWOOD').id
    const visitorSlot = db.parking.slots.find((s) => s.societyId === gw && s.usage === 'VISITOR' && s.operationalStatus === 'ACTIVE')!
    const flatId = db.flats.find((f) => f.societyId === gw)!.id
    await expect(parkingApi.createAllocation({ slotId: visitorSlot.id, allocationType: 'PERMANENT', flatId })).rejects.toMatchObject({ status: 409, code: 'SLOT_NOT_SUITABLE' })
  })
})

describe('payments', () => {
  it('records an office payment for the server’s outstanding amount only', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const active = (await parkingApi.sessions({ scope: 'ACTIVE', paid: true, size: 20 })).content.find((s) => s.charges && Number(s.charges.outstanding?.amount) > 0)!
    expect(active).toBeTruthy()
    await expect(api.post('/parking/payments/manual', { sessionId: active.id, method: 'CASH', amount: '1.00' })).rejects.toMatchObject({ status: 409, code: 'PAYMENT_AMOUNT_MISMATCH' })
    const payment = await parkingApi.recordManualPayment({ sessionId: active.id, method: 'CASH' })
    expect(payment.status).toBe('PAID')
    expect(payment.receipt?.receiptNumber).toMatch(/^GREENWOOD-RC-/)
    const after = await parkingApi.session(active.id)
    expect(after.charges?.outstanding?.amount).toBe('0.00')
  })

  it('does not count pending payments as revenue', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const before = await parkingApi.overview()
    const pending = db.parking.payments.find((p) => p.societyId === society('GREENWOOD').id && p.status === 'PENDING')!
    expect(Number(before.pendingAmount.amount)).toBeGreaterThan(0)
    await parkingApi.confirmPayment(pending.id, { method: 'BANK_TRANSFER', reference: 'NEFT123456' })
    const after = await parkingApi.overview()
    expect(after.pendingPayments).toBe(before.pendingPayments - 1)
    const permit = db.parking.permits.find((p) => p.id === pending.permitId)!
    expect(permit.status).toBe('ACTIVE')
  })

  it('refuses gate actions for admins (guards only)', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const active = db.parking.sessions.find((s) => s.societyId === society('GREENWOOD').id && s.status === 'ACTIVE')!
    await expect(api.post(`/parking/sessions/${active.id}/close`, {})).rejects.toMatchObject({ status: 403 })
    await expect(api.post('/parking/verifications', { vehicleNumber: active.vehicleNumber })).rejects.toMatchObject({ status: 403 })
  })
})
