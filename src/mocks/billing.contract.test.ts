// The billing mock must enforce docs/contracts/billing.md: idempotent month runs, exact amounts, partial payments
// capped at the balance, ageing buckets, and the backend's tenant rules. Through the real API module and client.
import { beforeEach, describe, expect, it } from 'vitest'
import { billingApi } from '@/features/billing/api'
import { addMonths, periodOf } from '@/features/billing/period'
import { useSocietyStore } from '@/store/societyStore'
import { DEMO, setupMockApi, signInAs } from '@/test/utils'
import { toLocalDateString } from '@/utils/format'
import { sumPaise, toPaise } from '@/utils/money'
import { daysOverdue } from './billingModel'
import type { MockDb } from './db'

let db: MockDb
const society = (code: string) => db.societies.find((s) => s.code === code)!
const gw = () => society('GREENWOOD').id
const current = () => periodOf(new Date())
const today = () => toLocalDateString(new Date())

beforeEach(() => {
  db = setupMockApi()
})

describe('tenant isolation', () => {
  it('hides another society’s bills and refuses its X-Society-Id', async () => {
    await signInAs(DEMO.lakeviewAdmin)
    const gwBill = db.billing.bills.find((b) => b.societyId === gw())!
    await expect(billingApi.bill(gwBill.id)).rejects.toMatchObject({ status: 404, code: 'BILL_NOT_FOUND' })
    await expect(billingApi.recordPayment(gwBill.id, { amount: '1', mode: 'CASH', reference: null, paidOn: today() })).rejects.toMatchObject({ status: 404 })
    useSocietyStore.setState({ societyId: gw() })
    await expect(billingApi.bills({})).rejects.toMatchObject({ status: 403, code: 'SOCIETY_ACCESS_DENIED' })
  })
})

describe('rate configuration', () => {
  it('reports RATE_CONFIG_NOT_SET for a society without rates, and validates a save', async () => {
    await signInAs(DEMO.superAdmin)
    useSocietyStore.setState({ societyId: society('SILVEROAK').id })
    await expect(billingApi.rateConfig()).rejects.toMatchObject({ status: 404, code: 'RATE_CONFIG_NOT_SET' })
    await expect(billingApi.preview(current())).rejects.toMatchObject({ status: 409, code: 'RATE_CONFIG_NOT_SET' })
    const err = await billingApi.saveRateConfig({ components: [{ code: 'm', name: 'M', basis: 'PER_FLAT', rate: '1.234' }], dueDay: 31 }).catch((e) => e)
    expect(Object.keys(err.fieldErrors).sort()).toEqual(['components[0].code', 'components[0].name', 'components[0].rate', 'dueDay'])
    const saved = await billingApi.saveRateConfig({ components: [{ code: 'FLAT', name: 'Flat charge', basis: 'PER_FLAT', rate: '2500.5' }], dueDay: 5 })
    expect(saved.components[0].rate).toEqual({ amount: '2500.50', currency: 'INR' })
  })
})

describe('generating a month', () => {
  it('previews without saving, computes exact lines, then creates one bill per flat', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const before = db.billing.bills.length
    const preview = await billingApi.preview(current())
    expect(db.billing.bills.length).toBe(before) // nothing saved
    const flats = db.flats.filter((f) => f.societyId === gw() && f.status === 'ACTIVE')
    expect(preview).toMatchObject({ newBills: flats.length, alreadyBilled: 0, dueDate: `${current()}-10` })
    // 1,450 sq ft × ₹3.00 + ₹500 + ₹350 = ₹5,200.00, exactly.
    const big = preview.bills.find((b) => b.lines[0].description.startsWith('1,450 sq ft'))!
    expect(big.lines.map((l) => l.amount.amount)).toEqual(['4350.00', '500.00', '350.00'])
    expect(big.total.amount).toBe('5200.00')
    expect(toPaise(preview.total.amount)).toBe(sumPaise(preview.bills.map((b) => b.total)))

    const run = await billingApi.generate(current(), 'key-1')
    expect(run).toMatchObject({ created: flats.length, skipped: 0, total: preview.total })
    const bills = db.billing.bills.filter((b) => b.societyId === gw() && b.period === current())
    expect(new Set(bills.map((b) => b.flatId)).size).toBe(flats.length)
    expect(new Set(bills.map((b) => b.number)).size).toBe(flats.length)
  })

  it('is idempotent: running the same month again creates nothing', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const first = await billingApi.generate(current(), 'key-a')
    const count = db.billing.bills.length
    const again = await billingApi.generate(current(), 'key-b') // a different key: the (flat, period) rule still holds
    expect(again).toMatchObject({ created: 0, skipped: first.created, total: { amount: '0.00' } })
    expect(db.billing.bills.length).toBe(count)
    expect(await billingApi.preview(current())).toMatchObject({ newBills: 0, alreadyBilled: first.created })
  })

  it('bills only the flats that are missing (e.g. a flat added mid-month)', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const last = addMonths(current(), -1) // seeded
    const removed = db.billing.bills.find((b) => b.societyId === gw() && b.period === last)!
    db.billing.bills = db.billing.bills.filter((b) => b.id !== removed.id)
    expect(await billingApi.generate(last, 'key-x')).toMatchObject({ created: 1 })
    expect(db.billing.bills.filter((b) => b.societyId === gw() && b.period === last && b.flatId === removed.flatId)).toHaveLength(1)
  })

  it('warns about flats without an area and refuses bad periods', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const flat = db.flats.find((f) => f.societyId === gw())!
    flat.areaSqft = null
    const preview = await billingApi.preview(current())
    expect(preview.warnings.some((w) => w.includes('has no area'))).toBe(true)
    await expect(billingApi.preview('2026-13')).rejects.toMatchObject({ status: 400, fieldErrors: { period: expect.any(String) } })
    await expect(billingApi.preview(addMonths(current(), 2))).rejects.toMatchObject({ status: 400 })
  })
})

describe('payments', () => {
  it('accepts partial payments, caps them at the balance and marks the bill paid when settled', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const row = db.billing.bills.find((b) => b.societyId === gw() && b.payments.length === 0)!
    const total = (await billingApi.bill(row.id)).total.amount
    await expect(billingApi.recordPayment(row.id, { amount: '0', mode: 'CASH', reference: null, paidOn: today() })).rejects.toMatchObject({ fieldErrors: { amount: expect.any(String) } })
    await expect(billingApi.recordPayment(row.id, { amount: '1000', mode: 'UPI', reference: null, paidOn: today() })).rejects.toMatchObject({ fieldErrors: { reference: expect.any(String) } })
    const partial = await billingApi.recordPayment(row.id, { amount: '1000.10', mode: 'UPI', reference: 'UPI/1', paidOn: today() })
    expect(partial).toMatchObject({ status: 'PARTIALLY_PAID', paid: { amount: '1000.10' } })
    expect(toPaise(partial.balance.amount)).toBe(toPaise(total) - 100010)
    await expect(billingApi.recordPayment(row.id, { amount: total, mode: 'CASH', reference: null, paidOn: today() })).rejects.toMatchObject({ status: 400, fieldErrors: { amount: expect.stringMatching(/More than the balance/) } })
    const paid = await billingApi.recordPayment(row.id, { amount: partial.balance.amount, mode: 'CHEQUE', reference: 'CHQ 000123', paidOn: today() })
    expect(paid).toMatchObject({ status: 'PAID', balance: { amount: '0.00' }, overdue: false })
    expect(paid.payments).toHaveLength(2)
    await expect(billingApi.recordPayment(row.id, { amount: '1', mode: 'CASH', reference: null, paidOn: today() })).rejects.toMatchObject({ status: 409, code: 'BILL_ALREADY_PAID' })
  })

  it('refuses a payment dated in the future', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const row = db.billing.bills.find((b) => b.societyId === gw() && b.payments.length === 0)!
    const tomorrow = toLocalDateString(new Date(Date.now() + 86_400_000))
    await expect(billingApi.recordPayment(row.id, { amount: '1', mode: 'CASH', reference: null, paidOn: tomorrow })).rejects.toMatchObject({ fieldErrors: { paidOn: expect.any(String) } })
  })
})

describe('defaulters', () => {
  it('ages overdue balances into buckets that add up to each flat’s total', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    const rows = await billingApi.defaulters(today())
    expect(rows.length).toBeGreaterThan(0)
    for (const r of rows) {
      const b = r.buckets
      expect(sumPaise([b.days0to30, b.days31to60, b.days61to90, b.days90plus])).toBe(toPaise(r.totalOverdue.amount))
    }
    const totals = rows.map((r) => toPaise(r.totalOverdue.amount))
    expect(totals).toEqual([...totals].sort((a, b) => b - a))
    // Seeded unpaid bills from four months back fall in the oldest buckets.
    expect(rows.some((r) => toPaise(r.buckets.days61to90.amount) + toPaise(r.buckets.days90plus.amount) > 0)).toBe(true)
  })

  it('counts a bill from the day after its due date, and leaves out payments made after "as of"', async () => {
    await signInAs(DEMO.greenwoodAdmin)
    expect(daysOverdue('2026-11-10', '2026-11-10')).toBe(0)
    expect(daysOverdue('2026-11-10', '2026-11-11')).toBe(1)
    expect(daysOverdue('2026-10-10', '2026-11-09')).toBe(30)
    const bill = db.billing.bills.find((b) => b.societyId === gw() && b.payments.length === 0 && b.period === addMonths(current(), -1))!
    const dueNextDay = toLocalDateString(new Date(new Date(`${bill.dueDate}T12:00:00`).getTime() + 86_400_000))
    const before = (await billingApi.defaulters(dueNextDay)).find((r) => r.flat.id === bill.flatId)
    expect(before).toBeDefined()
    expect(toPaise(before!.buckets.days0to30.amount)).toBeGreaterThanOrEqual(bill.totalPaise)
    const todayBefore = (await billingApi.defaulters(today())).find((r) => r.flat.id === bill.flatId)!
    await billingApi.recordPayment(bill.id, { amount: (await billingApi.bill(bill.id)).total.amount, mode: 'CASH', reference: null, paidOn: today() })
    // Paid today: it still counts as overdue as of the day after its due date, but no longer as of today.
    expect((await billingApi.defaulters(dueNextDay)).find((r) => r.flat.id === bill.flatId)).toEqual(before)
    const todayAfter = (await billingApi.defaulters(today())).find((r) => r.flat.id === bill.flatId)
    expect(todayAfter?.overdueBills ?? 0).toBe(todayBefore.overdueBills - 1)
    expect(toPaise(todayAfter?.totalOverdue.amount ?? '0')).toBe(toPaise(todayBefore.totalOverdue.amount) - bill.totalPaise)
  })
})
