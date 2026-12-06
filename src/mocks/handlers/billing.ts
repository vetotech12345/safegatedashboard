// DEVELOPMENT ONLY. Mock of the maintenance billing API proposed in docs/contracts/billing.md (admin side).

import { addMonths, isPeriod, periodOf } from '@/features/billing/period'
import type { ChargeBasis, Defaulter, PaymentMode } from '@/features/billing/types'
import { toLocalDateString } from '@/utils/format'
import { isAmount, moneyFromPaise, toPaise } from '@/utils/money'
import type { RateConfigRow } from '../billingDb'
import { balancePaise, billableFlats, billLines, createBill, daysOverdue, dueDateOf, toBill } from '../billingModel'
import { adminContext, audit, flatRef, flatResidentIds, inScope, notify } from '../context'
import type { MockDb } from '../db'
import { bodyOf, fail, paginate, pageParams, route, type MockRequest } from '../http'
import { newId } from '../prng'
import { trimToNull, Validator } from '../validate'

const BILL_NOT_FOUND: [string, string] = ['BILL_NOT_FOUND', 'This bill no longer exists.']
const MODES: PaymentMode[] = ['CASH', 'UPI', 'BANK_TRANSFER', 'CHEQUE', 'CARD']
const today = () => toLocalDateString(new Date())

function configOf(db: MockDb, societyId: string): RateConfigRow {
  const config = db.billing.configs.find((c) => c.societyId === societyId)
  if (!config) throw fail.conflict('RATE_CONFIG_NOT_SET', 'Set the maintenance rates before generating bills.')
  return config
}

const toConfig = (c: RateConfigRow) => ({
  components: c.components.map((x) => ({ code: x.code, name: x.name, basis: x.basis, rate: moneyFromPaise(x.ratePaise) })),
  dueDay: c.dueDay,
  updatedAt: c.updatedAt,
  updatedBy: c.updatedByName,
})

/** Validates the period of a run: YYYY-MM, at most one month ahead. */
function runPeriod(req: MockRequest): string {
  const { period } = bodyOf<{ period: string }>(req)
  const v = new Validator()
  v.check(isPeriod(period), 'period', 'Use a month like 2026-11')
  v.check(!isPeriod(period) || period <= addMonths(periodOf(new Date()), 1), 'period', 'At most one month ahead')
  v.done()
  return period!
}

/** Flats of the society without a bill for the period: the idempotency rule (unique flat + period). */
function unbilled(db: MockDb, societyId: string, period: string) {
  const billed = new Set(db.billing.bills.filter((b) => b.societyId === societyId && b.period === period).map((b) => b.flatId))
  const flats = billableFlats(db, societyId)
  return { fresh: flats.filter((f) => !billed.has(f.id)), alreadyBilled: flats.length - flats.filter((f) => !billed.has(f.id)).length }
}

const byFlat = (db: MockDb) => (a: { flatId: string }, b: { flatId: string }) => flatRef(db, a.flatId).label.localeCompare(flatRef(db, b.flatId).label, 'en', { numeric: true })

// ---------------------------------------------------------------- rate configuration

route('GET', '/billing/rate-config', ({ req, db }) => {
  const { societyId } = adminContext(db, req)
  const config = db.billing.configs.find((c) => c.societyId === societyId)
  if (!config) throw fail.notFound('RATE_CONFIG_NOT_SET', 'Maintenance rates are not set yet.')
  return toConfig(config)
})

route('PUT', '/billing/rate-config', ({ req, db }) => {
  const { user, societyId } = adminContext(db, req)
  const body = bodyOf<{ components: { code: string; name: string; basis: ChargeBasis; rate: string }[]; dueDay: number }>(req)
  const components = Array.isArray(body.components) ? body.components : []
  const v = new Validator()
  v.check(components.length >= 1 && components.length <= 10, 'components', 'Add 1–10 charges')
  const codes = new Set<string>()
  components.forEach((c, i) => {
    v.check(/^[A-Z0-9_]{2,12}$/.test(c.code ?? ''), `components[${i}].code`, '2–12 capital letters, digits or _')
    v.check(!codes.has(c.code), `components[${i}].code`, 'Codes must be unique')
    codes.add(c.code)
    const name = trimToNull(c.name)
    v.check(!!name && name.length >= 2 && name.length <= 40, `components[${i}].name`, 'Name must be 2–40 characters')
    v.check(c.basis === 'PER_FLAT' || c.basis === 'PER_SQFT', `components[${i}].basis`, 'Choose a basis')
    v.check(typeof c.rate === 'string' && isAmount(c.rate), `components[${i}].rate`, 'Use a number with up to 2 decimals')
  })
  const dueDay = typeof body.dueDay === 'number' ? body.dueDay : 0
  v.check(Number.isInteger(dueDay) && dueDay >= 1 && dueDay <= 28, 'dueDay', 'Choose a day from 1 to 28')
  v.done()
  const row: RateConfigRow = {
    societyId,
    components: components.map((c) => ({ code: c.code, name: c.name.trim(), basis: c.basis, ratePaise: toPaise(c.rate) })),
    dueDay,
    updatedAt: new Date().toISOString(),
    updatedByName: user.name,
  }
  db.billing.configs = [...db.billing.configs.filter((c) => c.societyId !== societyId), row]
  audit(db, societyId, user, 'BILLING_RATES_UPDATED', 'BILLING', null, 'Updated maintenance rates')
  return toConfig(row)
})

// ---------------------------------------------------------------- runs (idempotent per flat + period)

route('POST', '/billing/runs/preview', ({ req, db }) => {
  const { societyId } = adminContext(db, req)
  const period = runPeriod(req)
  const config = configOf(db, societyId)
  const { fresh, alreadyBilled } = unbilled(db, societyId, period)
  const warnings: string[] = []
  const bills = fresh
    .map((f) => {
      const flat = flatRef(db, f.id)
      const { lines, warnings: w } = billLines(config, f, flat.label)
      warnings.push(...w)
      const total = lines.reduce((s, l) => s + l.amountPaise, 0)
      return { flatId: f.id, flat, lines: lines.map((l) => ({ code: l.code, name: l.name, description: l.description, amount: moneyFromPaise(l.amountPaise) })), totalPaise: total }
    })
    .sort(byFlat(db))
  return {
    period, dueDate: dueDateOf(period, config.dueDay), newBills: bills.length, alreadyBilled, warnings,
    total: moneyFromPaise(bills.reduce((s, b) => s + b.totalPaise, 0)),
    bills: bills.map((b) => ({ flat: b.flat, lines: b.lines, total: moneyFromPaise(b.totalPaise) })),
  }
})

route('POST', '/billing/runs', ({ req, db }) => {
  const { user, societyId } = adminContext(db, req)
  const period = runPeriod(req)
  const config = configOf(db, societyId)
  const { fresh, alreadyBilled } = unbilled(db, societyId, period)
  const issuedAt = new Date().toISOString()
  const created = fresh.map((f) => createBill(db, config, f, period, issuedAt))
  db.billing.bills.push(...created)
  for (const b of created) notify(db, flatResidentIds(db, [b.flatId]), 'MAINTENANCE_BILL', `Maintenance bill for ${period}`, `${b.number} · due ${b.dueDate}`, 'MAINTENANCE_BILL', b.id)
  if (created.length) audit(db, societyId, user, 'BILLING_RUN', 'BILLING', null, `Generated ${created.length} maintenance bills for ${period}`)
  return { status: created.length ? 201 : 200, data: { period, created: created.length, skipped: alreadyBilled, total: moneyFromPaise(created.reduce((s, b) => s + b.totalPaise, 0)) } }
})

// ---------------------------------------------------------------- bills and payments

route('GET', '/billing/bills', ({ req, db }) => {
  const { societyId } = adminContext(db, req)
  const { page, size } = pageParams(req)
  const { period, status, overdue, flatId } = req.query
  const t = today()
  const rows = db.billing.bills
    .filter((b) => b.societyId === societyId && (!period || b.period === period) && (!flatId || b.flatId === flatId))
    .map((b) => ({ row: b, dto: toBill(db, b, t) }))
    .filter(({ dto }) => (!status || dto.status === status) && (overdue !== 'true' || dto.overdue))
    .sort((a, b) => b.row.period.localeCompare(a.row.period) || byFlat(db)(a.row, b.row))
  const result = paginate(rows, page, size)
  return { ...result, content: result.content.map(({ dto }) => dto) }
})

route('GET', '/billing/bills/:id', ({ req, db }) => {
  const { societyId } = adminContext(db, req)
  return toBill(db, inScope(db.billing.bills.find((b) => b.id === req.params.id), societyId, BILL_NOT_FOUND), today())
})

route('POST', '/billing/bills/:id/payments', ({ req, db }) => {
  const { user, societyId } = adminContext(db, req)
  const bill = inScope(db.billing.bills.find((b) => b.id === req.params.id), societyId, BILL_NOT_FOUND)
  const balance = balancePaise(bill)
  if (balance <= 0) throw fail.conflict('BILL_ALREADY_PAID', 'This bill is already paid in full.')
  const body = bodyOf<{ amount: string; mode: PaymentMode; reference: string | null; paidOn: string }>(req)
  const v = new Validator()
  const amountOk = typeof body.amount === 'string' && isAmount(body.amount)
  v.check(amountOk && toPaise(body.amount!) > 0, 'amount', 'Enter an amount above zero')
  v.check(!amountOk || toPaise(body.amount!) <= balance, 'amount', `More than the balance of ₹${moneyFromPaise(balance).amount}`)
  v.check(MODES.includes(body.mode!), 'mode', 'Choose a payment mode')
  const reference = trimToNull(body.reference)
  v.check(body.mode === 'CASH' || !!reference, 'reference', 'Enter the transaction or cheque reference')
  v.maxLength(reference, 60, 'reference')
  v.check(/^\d{4}-\d{2}-\d{2}$/.test(body.paidOn ?? '') && body.paidOn! <= today(), 'paidOn', 'Choose a date that is not in the future')
  v.done()
  bill.payments.push({ id: newId(), amountPaise: toPaise(body.amount!), mode: body.mode!, reference, paidOn: body.paidOn!, recordedByName: user.name ?? 'Society office', recordedAt: new Date().toISOString() })
  notify(db, flatResidentIds(db, [bill.flatId]), 'MAINTENANCE_PAYMENT', `Payment received for ${bill.number}`, `₹${body.amount}`, 'MAINTENANCE_BILL', bill.id)
  audit(db, societyId, user, 'BILL_PAYMENT_RECORDED', 'MAINTENANCE_BILL', bill.id, `Recorded ₹${body.amount} (${body.mode}) on ${bill.number}`)
  return { status: 201, data: toBill(db, bill, today()) }
})

// ---------------------------------------------------------------- defaulters

route('GET', '/billing/defaulters', ({ req, db }) => {
  const { societyId } = adminContext(db, req)
  const asOf = req.query.asOf ?? today()
  if (!/^\d{4}-\d{2}-\d{2}$/.test(asOf)) throw fail.validation([{ field: 'asOf', message: 'asOf must be YYYY-MM-DD' }])
  const byFlatId = new Map<string, { oldest: string; count: number; b: [number, number, number, number] }>()
  for (const bill of db.billing.bills) {
    if (bill.societyId !== societyId) continue
    // The balance as of `asOf`: payments made after that date had not happened yet.
    const balance = bill.totalPaise - bill.payments.filter((p) => p.paidOn <= asOf).reduce((s, p) => s + p.amountPaise, 0)
    const days = daysOverdue(bill.dueDate, asOf)
    if (balance <= 0 || days <= 0) continue
    const entry = byFlatId.get(bill.flatId) ?? { oldest: bill.dueDate, count: 0, b: [0, 0, 0, 0] }
    entry.count++
    if (bill.dueDate < entry.oldest) entry.oldest = bill.dueDate
    entry.b[days <= 30 ? 0 : days <= 60 ? 1 : days <= 90 ? 2 : 3] += balance
    byFlatId.set(bill.flatId, entry)
  }
  const rows: Defaulter[] = [...byFlatId].map(([flatId, e]) => ({
    flat: flatRef(db, flatId), overdueBills: e.count, oldestDueDate: e.oldest,
    buckets: { days0to30: moneyFromPaise(e.b[0]), days31to60: moneyFromPaise(e.b[1]), days61to90: moneyFromPaise(e.b[2]), days90plus: moneyFromPaise(e.b[3]) },
    totalOverdue: moneyFromPaise(e.b[0] + e.b[1] + e.b[2] + e.b[3]),
  }))
  return rows.sort((a, b) => toPaise(b.totalOverdue.amount) - toPaise(a.totalOverdue.amount) || a.flat.label.localeCompare(b.flat.label, 'en', { numeric: true }))
})
