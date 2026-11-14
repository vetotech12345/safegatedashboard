// DEVELOPMENT ONLY. Parking rates, server quotes, payments, receipts and reports (backend V9) for the mock API.
// Every amount is computed here (playing the server), never in the React pages. Online payments do not exist.

import type { CreateRateRequest, PaymentMethod, UpdateRateRequest } from '@/features/parking/types'
import { toLocalDateString } from '@/utils/format'
import { adminContext, audit, flatResidentIds, inScope, notify } from '../context'
import type { MockDb, UserRow } from '../db'
import { bodyOf, fail, paginate, pageParams, route, type MockRequest } from '../http'
import type { PaymentRow, PermitRow, RateRow, SessionRow } from '../parkingDb'
import {
  ALL_TYPES,
  MANUAL_METHODS,
  acceptedMethods,
  calculate,
  fits,
  isOverstay,
  moneyOrZero,
  issueReceipt,
  rateInEffect,
  sessionMoney,
  settingsOf,
  slotCounts,
  slotState,
  toPayment,
  toQuote,
  toRate,
  toReceipt,
  toSession,
} from '../parkingModel'
import { newId } from '../prng'
import { Validator, trimToNull } from '../validate'

const now = () => new Date().toISOString()
const actor = (u: UserRow) => u.name ?? 'Society office'
const ctx = (db: MockDb, req: MockRequest) => adminContext(db, req)
const RATE_NOT_FOUND: [string, string] = ['RATE_NOT_FOUND', 'Rate not found.']
const PAYMENT_NOT_FOUND: [string, string] = ['PAYMENT_NOT_FOUND', 'Payment not found.']

function paise(value: unknown, field: string, required = false): number | null {
  if (value === undefined || value === null || value === '') {
    if (required) throw fail.field('VALIDATION_FAILED', field, 'must not be null')
    return null
  }
  const s = String(value).trim()
  if (!/^\d{1,10}(\.\d{1,2})?$/.test(s)) throw fail.field('VALIDATION_FAILED', field, 'Enter an amount with up to 2 decimals')
  return Math.round(Number(s) * 100)
}

function intIn(value: unknown, min: number, max: number, field: string): number | null {
  if (value === undefined || value === null || value === '') return null
  const n = Number(value)
  if (!Number.isInteger(n) || n < min || n > max) throw fail.field('VALIDATION_FAILED', field, `Must be between ${min} and ${max}`)
  return n
}

function percent(value: unknown, field: string): number | null {
  if (value === undefined || value === null || value === '') return null
  const n = Number(value)
  if (!Number.isFinite(n) || n < 0 || n > 100 || !/^\d{1,3}(\.\d{1,2})?$/.test(String(value).trim())) throw fail.field('VALIDATION_FAILED', field, 'Enter a percentage between 0 and 100')
  return n
}

function instant(value: unknown, field: string): string | null {
  if (value === undefined || value === null || value === '') return null
  const ms = Date.parse(String(value))
  if (Number.isNaN(ms)) throw fail.field('VALIDATION_FAILED', field, 'Invalid date-time')
  return new Date(ms).toISOString()
}

// ================================================================ rates

route('GET', '/parking/rates', ({ req, db }) => {
  const { societyId } = ctx(db, req)
  const q = req.query
  const includeInactive = q.includeInactive === 'true'
  return db.parking.rates
    .filter((r) => r.societyId === societyId)
    .filter((r) => includeInactive || rateInEffect(r))
    .filter((r) => !q.vehicleType || !r.vehicleType || fits(q.vehicleType as never, r.vehicleType))
    .filter((r) => !q.billingUnit || r.billingUnit === q.billingUnit)
    .filter((r) => !q.appliesTo || r.appliesTo === q.appliesTo || r.appliesTo === 'ALL')
    .sort((a, b) => Number(b.active) - Number(a.active) || a.code.localeCompare(b.code))
    .map((r) => toRate(db, r))
})

route('GET', '/parking/rates/:id', ({ req, db }) => {
  const { societyId } = ctx(db, req)
  return toRate(db, inScope(db.parking.rates.find((r) => r.id === req.params.id), societyId, RATE_NOT_FOUND))
})

route('POST', '/parking/rates', ({ req, db }) => {
  const { user, societyId } = ctx(db, req)
  const b = bodyOf<CreateRateRequest>(req)
  const code = String(b.code ?? '').trim()
  new Validator()
    .check(/^[A-Za-z0-9-]{2,30}$/.test(code), 'code', 'Code: 2-30 letters, digits or hyphens')
    .check(!!String(b.name ?? '').trim(), 'name', 'must not be blank')
    .maxLength(b.name ?? '', 80, 'name')
    .maxLength(b.description ?? '', 300, 'description')
    .maxLength(b.taxLabel ?? '', 30, 'taxLabel')
    .check(['VISITOR', 'RESIDENT', 'PUBLIC', 'ALL'].includes(b.appliesTo as string), 'appliesTo', 'must not be null')
    .check(['HOURLY', 'DAILY', 'MONTHLY'].includes(b.billingUnit as string), 'billingUnit', 'must not be null')
    .check(!b.vehicleType || ALL_TYPES.includes(b.vehicleType), 'vehicleType', 'Invalid vehicle type')
    .done()
  const amount = paise(b.amount, 'amount', true)!
  const maxPerDay = paise(b.maxPerDay, 'maxPerDay')
  if (maxPerDay !== null && b.billingUnit !== 'HOURLY') throw fail.field('VALIDATION_FAILED', 'maxPerDay', 'A daily cap applies to hourly rates only.')
  const from = instant(b.effectiveFrom, 'effectiveFrom')
  const until = instant(b.effectiveUntil, 'effectiveUntil')
  if (from && until && until <= from) throw fail.field('VALIDATION_FAILED', 'effectiveUntil', 'The end must be after the start.')
  if (b.areaId) inScope(db.parking.areas.find((a) => a.id === b.areaId), societyId, ['PARKING_AREA_NOT_FOUND', 'Parking area not found.'])
  if (db.parking.rates.some((r) => r.societyId === societyId && r.code.toLowerCase() === code.toLowerCase())) throw fail.field('RATE_CODE_TAKEN', 'code', 'A rate with this code already exists.', 409)
  const row: RateRow = {
    id: newId(), societyId, code: code.toUpperCase(), name: String(b.name).trim(), description: trimToNull(b.description), areaId: b.areaId ?? null, vehicleType: b.vehicleType ?? null,
    appliesTo: b.appliesTo!, billingUnit: b.billingUnit!, amountPaise: amount, freeMinutes: intIn(b.freeMinutes, 0, 10080, 'freeMinutes') ?? 0,
    gracePeriodMinutes: intIn(b.gracePeriodMinutes, 0, 240, 'gracePeriodMinutes') ?? 0, maxPerDayPaise: maxPerDay, overstayHourlyPaise: paise(b.overstayHourlyRate, 'overstayHourlyRate'),
    taxPercent: percent(b.taxPercent, 'taxPercent'), taxLabel: trimToNull(b.taxLabel), effectiveFrom: from ?? now(), effectiveUntil: until, active: true, createdAt: now(),
  }
  db.parking.rates.push(row)
  audit(db, societyId, user, 'PARKING_RATE_CREATED', 'PARKING_RATE', row.id, `Rate ${row.code} created`)
  return { status: 201, data: toRate(db, row) }
})

route('PATCH', '/parking/rates/:id', ({ req, db }) => {
  const { user, societyId } = ctx(db, req)
  const r = inScope(db.parking.rates.find((x) => x.id === req.params.id), societyId, RATE_NOT_FOUND)
  const b = bodyOf<UpdateRateRequest>(req)
  new Validator()
    .check(b.name === undefined || (String(b.name).trim().length >= 1 && String(b.name).length <= 80), 'name', 'Name: 1-80 characters')
    .maxLength(b.description ?? '', 300, 'description')
    .maxLength(b.taxLabel ?? '', 30, 'taxLabel')
    .done()
  const amount = paise(b.amount, 'amount')
  const maxPerDay = paise(b.maxPerDay, 'maxPerDay')
  if (maxPerDay !== null && r.billingUnit !== 'HOURLY') throw fail.field('VALIDATION_FAILED', 'maxPerDay', 'A daily cap applies to hourly rates only.')
  const until = b.effectiveUntil === undefined ? undefined : instant(b.effectiveUntil, 'effectiveUntil')
  if (until && r.effectiveFrom && until <= r.effectiveFrom) throw fail.field('VALIDATION_FAILED', 'effectiveUntil', 'The end must be after the start.')
  if (b.name !== undefined) r.name = String(b.name).trim()
  if (b.description !== undefined) r.description = trimToNull(b.description)
  if (amount !== null) r.amountPaise = amount
  const free = intIn(b.freeMinutes, 0, 10080, 'freeMinutes')
  if (free !== null) r.freeMinutes = free
  const grace = intIn(b.gracePeriodMinutes, 0, 240, 'gracePeriodMinutes')
  if (grace !== null) r.gracePeriodMinutes = grace
  if (b.clearMaxPerDay) r.maxPerDayPaise = null
  else if (maxPerDay !== null) r.maxPerDayPaise = maxPerDay
  if (b.overstayHourlyRate !== undefined) r.overstayHourlyPaise = paise(b.overstayHourlyRate, 'overstayHourlyRate')
  if (b.taxPercent !== undefined) r.taxPercent = percent(b.taxPercent, 'taxPercent')
  if (b.taxLabel !== undefined) r.taxLabel = trimToNull(b.taxLabel)
  if (until !== undefined) r.effectiveUntil = until
  if (b.active !== undefined) r.active = b.active
  audit(db, societyId, user, 'PARKING_RATE_UPDATED', 'PARKING_RATE', r.id, `Rate ${r.code} updated`)
  return toRate(db, r)
})

// ================================================================ quotes (server-side pricing)

route('POST', '/parking/quotes', ({ req, db }) => {
  const { societyId } = ctx(db, req)
  const b = bodyOf<{ rateId?: string; vehicleType?: string; from?: string; until?: string; sessionId?: string }>(req)
  const settings = settingsOf(db, societyId)
  if (b.sessionId) {
    const s = inScope(db.parking.sessions.find((x) => x.id === b.sessionId), societyId, ['PARKING_SESSION_NOT_FOUND', 'Parking session not found.'])
    const m = sessionMoney(db, s)
    if (!m) throw fail.conflict('NOTHING_TO_PAY', 'This session has no parking charges.')
    const end = s.exitAt ? Date.parse(s.exitAt) : Date.now()
    return toQuote(db, m.rate, { ...m.charge, total: m.due }, { from: Date.parse(s.entryAt), until: end, alreadyPaid: m.paid + m.waived, sessionId: s.id })
  }
  if (!b.rateId) throw fail.field('VALIDATION_FAILED', 'rateId', 'Choose a rate or a session')
  const rate = inScope(db.parking.rates.find((r) => r.id === b.rateId), societyId, RATE_NOT_FOUND)
  if (!rateInEffect(rate)) throw fail.conflict('RATE_NOT_APPLICABLE', 'This rate is not in effect.')
  if (b.vehicleType && rate.vehicleType && !fits(b.vehicleType as never, rate.vehicleType)) throw fail.conflict('RATE_NOT_APPLICABLE', 'This rate does not apply to this vehicle type.')
  const from = b.from ? Date.parse(b.from) : Date.now()
  const until = b.until ? Date.parse(b.until) : NaN
  if (Number.isNaN(from) || Number.isNaN(until) || until <= from) throw fail.field('INVALID_PARKING_WINDOW', 'until', 'The end must be after the start.')
  if (until - from > 366 * 86_400_000) throw fail.field('INVALID_PARKING_WINDOW', 'until', 'The window is too long.')
  return toQuote(db, rate, calculate(rate, settings.currency, from, until, null, settings.freeGraceMinutes), { from, until })
})

// ================================================================ payments

interface Target {
  session: SessionRow | null
  permit: PermitRow | null
  outstanding: number
  flatId: string | null
  vehicleNumber: string
  description: string
}

function targetOf(db: MockDb, societyId: string, sessionId: unknown, permitId: unknown): Target {
  if (!!sessionId === !!permitId) throw fail.field('VALIDATION_FAILED', 'sessionId', 'Choose either a parking session or a permit.')
  if (sessionId) {
    const s = inScope(db.parking.sessions.find((x) => x.id === sessionId), societyId, ['PARKING_SESSION_NOT_FOUND', 'Parking session not found.'])
    const m = sessionMoney(db, s)
    return { session: s, permit: null, outstanding: m?.outstanding ?? 0, flatId: s.flatId, vehicleNumber: s.vehicleNumber, description: `Parking session · ${s.vehicleNumber}` }
  }
  const p = inScope(db.parking.permits.find((x) => x.id === permitId), societyId, ['PERMIT_NOT_FOUND', 'Permit not found.'])
  const pending = db.parking.payments.find((x) => x.permitId === p.id && x.status === 'PENDING')
  const paid = db.parking.payments.some((x) => x.permitId === p.id && (x.status === 'PAID' || x.status === 'WAIVED'))
  return { session: null, permit: p, outstanding: paid ? 0 : (pending?.amountPaise ?? 0), flatId: p.flatId, vehicleNumber: p.vehicleNumber, description: `Monthly permit ${p.permitNumber}` }
}

function event(p: PaymentRow, type: PaymentRow['history'][number]['type'], by: string | null, reason: string | null = null) {
  p.history.push({ type, status: p.status, amountPaise: p.amountPaise, method: p.method, reference: p.reference, reason, actor: by, at: now() })
}

/** Applies a confirmed or waived amount: session paid amount, or activates a paid permit and its allocation. */
function settle(db: MockDb, p: PaymentRow) {
  if (p.sessionId) {
    const s = db.parking.sessions.find((x) => x.id === p.sessionId)
    if (s && p.status === 'PAID') s.paidPaise += p.amountPaise
  }
  if (p.permitId) {
    const permit = db.parking.permits.find((x) => x.id === p.permitId)
    if (permit?.status === 'PENDING_PAYMENT') {
      permit.status = 'ACTIVE'
      const allocation = db.parking.allocations.find((a) => a.id === permit.allocationId)
      if (allocation?.status === 'PENDING') allocation.status = 'ACTIVE'
    }
  }
}

function notifyPaid(db: MockDb, p: PaymentRow, title: string) {
  if (p.flatId) notify(db, flatResidentIds(db, [p.flatId]), 'PARKING_UPDATE', title, 'Your parking payment has been updated. Open the app for the receipt.', 'PARKING_PAYMENT', p.id)
}

route('GET', '/parking/payments', ({ req, db }) => {
  const { societyId } = ctx(db, req)
  const q = req.query
  const from = instant(q.from, 'from')
  const to = instant(q.to, 'to')
  const items = db.parking.payments
    .filter((p) => p.societyId === societyId)
    .filter((p) => !q.status || p.status === q.status)
    .filter((p) => !q.purpose || p.purpose === q.purpose)
    .filter((p) => !q.sessionId || p.sessionId === q.sessionId)
    .filter((p) => !q.permitId || p.permitId === q.permitId)
    .filter((p) => !from || p.createdAt >= from)
    .filter((p) => !to || p.createdAt < to)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const { page, size } = pageParams(req)
  const pageData = paginate(items, page, size)
  return { ...pageData, content: pageData.content.map((p) => toPayment(db, p, false)) }
})

route('GET', '/parking/payments/:id', ({ req, db }) => {
  const { societyId } = ctx(db, req)
  return toPayment(db, inScope(db.parking.payments.find((p) => p.id === req.params.id), societyId, PAYMENT_NOT_FOUND))
})

route('POST', '/parking/payments/manual', ({ req, db }) => {
  const { user, societyId } = ctx(db, req)
  const b = bodyOf<{ sessionId?: string; permitId?: string; method?: PaymentMethod; reference?: string; amount?: string; payerName?: string; notes?: string; confirm?: boolean }>(req)
  new Validator()
    .required(b.method, 'method', 'method is required')
    .maxLength(b.reference ?? '', 100, 'reference')
    .maxLength(b.payerName ?? '', 80, 'payerName')
    .maxLength(b.notes ?? '', 200, 'notes')
    .done()
  const target = targetOf(db, societyId, b.sessionId, b.permitId)
  const settings = settingsOf(db, societyId)
  if (!MANUAL_METHODS.includes(b.method!) || !acceptedMethods(settings).includes(b.method!)) throw fail.field('PAYMENT_METHOD_NOT_ACCEPTED', 'method', 'This payment method is not accepted by the society.')
  const pendingSession = target.session && db.parking.payments.find((p) => p.sessionId === target.session!.id && p.status === 'PENDING')
  if (pendingSession) throw fail.conflict('PAYMENT_INVALID_STATE', `A pending payment already exists for this item. Confirm payment ${pendingSession.id} instead.`)
  if (target.permit) {
    const pendingPermit = db.parking.payments.find((p) => p.permitId === target.permit!.id && p.status === 'PENDING')
    if (pendingPermit) throw fail.conflict('PAYMENT_INVALID_STATE', `A pending payment already exists for this item. Confirm payment ${pendingPermit.id} instead.`)
  }
  if (target.outstanding === 0) throw fail.conflict('NOTHING_TO_PAY', 'Nothing is outstanding for this item.')
  const amount = paise(b.amount, 'amount')
  if (amount !== null && amount !== target.outstanding) throw fail.field('PAYMENT_AMOUNT_MISMATCH', 'amount', `The outstanding amount is ${(target.outstanding / 100).toFixed(2)}.`, 409)
  const by = actor(user)
  const confirm = b.confirm !== false
  const p: PaymentRow = {
    id: newId(), societyId, status: 'PENDING', amountPaise: target.outstanding, currency: settings.currency, method: b.method!, purpose: target.session ? 'SESSION' : 'PERMIT',
    sessionId: target.session?.id ?? null, permitId: target.permit?.id ?? null, flatId: target.flatId, vehicleNumber: target.vehicleNumber, description: trimToNull(b.notes) ?? target.description,
    reference: trimToNull(b.reference), payerName: trimToNull(b.payerName), createdAt: now(), paidAt: null, refundedAt: null, recordedBy: by, confirmedBy: null, statusReason: null, receiptId: null, history: [],
  }
  db.parking.payments.push(p)
  event(p, 'CREATED', by)
  if (confirm) {
    Object.assign(p, { status: 'PAID', paidAt: now(), confirmedBy: by })
    event(p, 'CONFIRMED', by)
    issueReceipt(db, p, by)
    settle(db, p)
    notifyPaid(db, p, 'Parking payment received')
  }
  audit(db, societyId, user, confirm ? 'PARKING_PAYMENT_CONFIRMED' : 'PARKING_PAYMENT_RECORDED', 'PARKING_PAYMENT', p.id, `Manual payment for ${p.vehicleNumber}`)
  return { status: 201, data: toPayment(db, p) }
})

function lockPayment(db: MockDb, req: MockRequest) {
  const { user, societyId } = ctx(db, req)
  return { user, societyId, p: inScope(db.parking.payments.find((x) => x.id === req.params.id), societyId, PAYMENT_NOT_FOUND) }
}

function reasonOf(req: MockRequest) {
  const reason = trimToNull(bodyOf<{ reason?: string }>(req).reason)
  if (!reason) throw fail.field('VALIDATION_FAILED', 'reason', 'A reason is required')
  new Validator().maxLength(reason, 200, 'reason').done()
  return reason
}

route('POST', '/parking/payments/:id/confirm', ({ req, db }) => {
  const { user, societyId, p } = lockPayment(db, req)
  const b = bodyOf<{ method?: PaymentMethod | null; reference?: string | null }>(req)
  new Validator().maxLength(b.reference ?? '', 100, 'reference').done()
  if (p.status !== 'PENDING') throw fail.conflict('PAYMENT_INVALID_STATE', 'Only pending payments can be confirmed.')
  const method = b.method ?? p.method
  if (!method || !MANUAL_METHODS.includes(method)) throw fail.field('PAYMENT_METHOD_NOT_ACCEPTED', 'method', 'Choose how the payment was received.')
  const by = actor(user)
  p.method = method
  if (b.reference !== undefined && b.reference !== null) p.reference = trimToNull(b.reference)
  Object.assign(p, { status: 'PAID', paidAt: now(), confirmedBy: by })
  event(p, 'CONFIRMED', by)
  issueReceipt(db, p, by)
  settle(db, p)
  audit(db, societyId, user, 'PARKING_PAYMENT_CONFIRMED', 'PARKING_PAYMENT', p.id, 'Payment confirmed')
  notifyPaid(db, p, 'Parking payment confirmed')
  return toPayment(db, p)
})

route('POST', '/parking/payments/:id/fail', ({ req, db }) => {
  const { user, societyId, p } = lockPayment(db, req)
  const reason = reasonOf(req)
  if (p.status !== 'PENDING') throw fail.conflict('PAYMENT_INVALID_STATE', 'Only pending payments can be marked as failed.')
  Object.assign(p, { status: 'FAILED', statusReason: reason })
  event(p, 'FAILED', actor(user), reason)
  audit(db, societyId, user, 'PARKING_PAYMENT_FAILED', 'PARKING_PAYMENT', p.id, 'Payment marked as failed')
  return toPayment(db, p)
})

route('POST', '/parking/payments/:id/refund', ({ req, db }) => {
  const { user, societyId, p } = lockPayment(db, req)
  const reason = reasonOf(req)
  if (p.status !== 'PAID') throw fail.conflict('PAYMENT_INVALID_STATE', 'Only confirmed payments can be refunded.')
  Object.assign(p, { status: 'REFUNDED', refundedAt: now(), statusReason: reason })
  event(p, 'REFUNDED', actor(user), reason)
  const s = p.sessionId ? db.parking.sessions.find((x) => x.id === p.sessionId) : undefined
  if (s) s.paidPaise = Math.max(0, s.paidPaise - p.amountPaise)
  audit(db, societyId, user, 'PARKING_PAYMENT_REFUNDED', 'PARKING_PAYMENT', p.id, 'Payment refunded')
  notifyPaid(db, p, 'Parking payment refunded')
  return toPayment(db, p)
})

route('POST', '/parking/payments/waivers', ({ req, db }) => {
  const { user, societyId } = ctx(db, req)
  const b = bodyOf<{ sessionId?: string; permitId?: string; reason?: string }>(req)
  const reason = trimToNull(b.reason)
  if (!reason) throw fail.field('VALIDATION_FAILED', 'reason', 'A reason is required')
  const target = targetOf(db, societyId, b.sessionId, b.permitId)
  const by = actor(user)
  let p = db.parking.payments.find((x) => x.status === 'PENDING' && ((target.session && x.sessionId === target.session.id) || (target.permit && x.permitId === target.permit.id)))
  if (!p) {
    if (target.outstanding === 0) throw fail.conflict('NOTHING_TO_PAY', 'Nothing is outstanding for this item.')
    p = {
      id: newId(), societyId, status: 'PENDING', amountPaise: target.outstanding, currency: settingsOf(db, societyId).currency, method: null, purpose: target.session ? 'SESSION' : 'PERMIT',
      sessionId: target.session?.id ?? null, permitId: target.permit?.id ?? null, flatId: target.flatId, vehicleNumber: target.vehicleNumber, description: target.description, reference: null,
      payerName: null, createdAt: now(), paidAt: null, refundedAt: null, recordedBy: by, confirmedBy: null, statusReason: null, receiptId: null, history: [],
    }
    db.parking.payments.push(p)
    event(p, 'CREATED', by)
  }
  Object.assign(p, { method: 'WAIVER', status: 'WAIVED', paidAt: now(), confirmedBy: by, statusReason: reason })
  event(p, 'WAIVED', by, reason)
  settle(db, p)
  audit(db, societyId, user, 'PARKING_PAYMENT_WAIVED', 'PARKING_PAYMENT', p.id, `Charges waived for ${p.vehicleNumber}`)
  return { status: 201, data: toPayment(db, p) }
})

route('GET', '/parking/receipts/:id', ({ req, db }) => {
  const { societyId } = ctx(db, req)
  const r = db.parking.receipts.find((x) => x.id === req.params.id || x.paymentId === req.params.id)
  return toReceipt(db, inScope(r, societyId, ['RECEIPT_NOT_FOUND', 'Receipt not found.']))
})

// ================================================================ reports (PARKING_REPORT_VIEW)

function localDate(value: string | undefined, field: string): string | null {
  if (!value) return null
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw fail.field('VALIDATION_FAILED', field, 'Use a date like 2026-11-04')
  return value
}

/** TimeRanges.reportRange: inclusive local dates, default last 7 days, at most 366 days. */
function reportRange(req: MockRequest) {
  const today = toLocalDateString(new Date())
  const to = localDate(req.query.to, 'to') ?? today
  const fromDefault = new Date()
  fromDefault.setDate(fromDefault.getDate() - 6)
  const from = localDate(req.query.from, 'from') ?? toLocalDateString(fromDefault)
  if (from > to) throw fail.field('VALIDATION_FAILED', 'from', 'The start must not be after the end.')
  const [fy, fm, fd] = from.split('-').map(Number)
  const [ty, tm, td] = to.split('-').map(Number)
  const start = new Date(fy, fm - 1, fd).getTime()
  const end = new Date(ty, tm - 1, td + 1).getTime()
  if (end - start > 366 * 86_400_000) throw fail.field('VALIDATION_FAILED', 'from', 'The range can be at most 366 days.')
  return { from, to, start, end }
}

route('GET', '/parking/reports/overview', ({ req, db }) => {
  const { societyId } = ctx(db, req)
  const nowMs = Date.now()
  const nowIso = new Date(nowMs).toISOString()
  const settings = settingsOf(db, societyId)
  const dayStart = new Date(nowMs)
  dayStart.setHours(0, 0, 0, 0)
  const monthStart = new Date(dayStart.getFullYear(), dayStart.getMonth(), 1).toISOString()
  const startIso = dayStart.toISOString()
  const states = db.parking.slots.filter((s) => s.societyId === societyId).map((s) => slotState(db, s, nowMs))
  const sessions = db.parking.sessions.filter((s) => s.societyId === societyId)
  const payments = db.parking.payments.filter((p) => p.societyId === societyId)
  const vehicles = db.parking.vehicles.filter((v) => v.societyId === societyId && v.active)
  const sum = (rows: PaymentRow[]) => rows.reduce((s, p) => s + p.amountPaise, 0)
  const pending = payments.filter((p) => p.status === 'PENDING')
  const live = (from: string, until: string | null) => from <= nowIso && (!until || until > nowIso)
  return {
    generatedAt: nowIso,
    slots: slotCounts(states),
    registeredVehicles: vehicles.filter((v) => v.registrationStatus === 'APPROVED').length,
    pendingVehicles: vehicles.filter((v) => v.registrationStatus === 'PENDING').length,
    vehiclesInside: sessions.filter((s) => s.status === 'ACTIVE').length,
    activeAllocations: db.parking.allocations.filter((a) => a.societyId === societyId && a.status === 'ACTIVE' && live(a.validFrom, a.validUntil)).length,
    activePermits: db.parking.permits.filter((p) => p.societyId === societyId && p.status === 'ACTIVE' && live(p.validFrom, p.validUntil)).length,
    expiredPermits: db.parking.permits.filter((p) => p.societyId === societyId && p.status === 'EXPIRED').length,
    pendingRequests: db.parking.requests.filter((r) => r.societyId === societyId && r.status === 'PENDING').length,
    overstays: sessions.filter((s) => isOverstay(db, s, nowMs)).length,
    todayEntries: sessions.filter((s) => s.entryAt >= startIso).length,
    todayExits: sessions.filter((s) => s.exitAt && s.exitAt >= startIso).length,
    pendingPayments: pending.length,
    pendingAmount: moneyOrZero(sum(pending), settings.currency),
    revenueToday: moneyOrZero(sum(payments.filter((p) => p.status === 'PAID' && p.paidAt && p.paidAt >= startIso)), settings.currency),
    revenueThisMonth: moneyOrZero(sum(payments.filter((p) => p.status === 'PAID' && p.paidAt && p.paidAt >= monthStart)), settings.currency),
  }
})

route('GET', '/parking/reports/occupancy', ({ req, db }) => {
  const { societyId } = ctx(db, req)
  const nowMs = Date.now()
  const states = db.parking.slots.filter((s) => s.societyId === societyId).map((s) => slotState(db, s, nowMs))
  const areas = db.parking.areas.filter((a) => a.societyId === societyId).sort((a, b) => a.name.localeCompare(b.name))
  const usages = [...new Set(states.map((s) => s.slot.usage))]
  return {
    generatedAt: new Date(nowMs).toISOString(),
    total: slotCounts(states),
    areas: areas.map((area) => {
      const counts = slotCounts(states.filter((s) => s.slot.areaId === area.id))
      return { area: { id: area.id, name: area.name, level: area.level }, code: area.code, usage: area.usage, active: area.status === 'ACTIVE', slots: counts, occupancyPercent: counts.inService ? Math.round((counts.occupied * 1000) / counts.inService) / 10 : 0 }
    }),
    usages: usages.map((usage) => ({ usage, slots: slotCounts(states.filter((s) => s.slot.usage === usage)) })),
  }
})

route('GET', '/parking/reports/sessions', ({ req, db }) => {
  const { societyId } = ctx(db, req)
  const range = reportRange(req)
  const startIso = new Date(range.start).toISOString()
  const endIso = new Date(range.end).toISOString()
  const nowMs = Date.now()
  const inRange = db.parking.sessions.filter((s) => s.societyId === societyId && s.entryAt >= startIso && s.entryAt < endIso)
  const byCategory: Record<string, number> = { RESIDENT: 0, VISITOR: 0, PAID: 0, SOCIETY: 0, STAFF: 0, SERVICE: 0, EMERGENCY: 0 }
  for (const s of inRange) byCategory[s.category] = (byCategory[s.category] ?? 0) + 1
  const completed = inRange.filter((s) => s.exitAt)
  const avg = completed.length ? Math.round(completed.reduce((sum, s) => sum + (Date.parse(s.exitAt!) - Date.parse(s.entryAt)) / 60_000, 0) / completed.length) : 0
  const filtered = inRange
    .filter((s) => !req.query.category || s.category === req.query.category)
    .filter((s) => !req.query.status || s.status === req.query.status)
    .sort((a, b) => b.entryAt.localeCompare(a.entryAt))
  const { page, size } = pageParams(req)
  const pageData = paginate(filtered, page, size)
  return {
    from: range.from,
    to: range.to,
    totalSessions: inRange.length,
    byCategory,
    paidSessions: inRange.filter((s) => !!s.rateId).length,
    overrideEntries: inRange.filter((s) => s.emergencyOverride).length,
    overstays: inRange.filter((s) => s.validUntil && (s.exitAt ? Date.parse(s.exitAt) : nowMs) > Date.parse(s.validUntil)).length,
    averageDurationMinutes: avg,
    sessions: { ...pageData, content: pageData.content.map((s) => toSession(db, s, false, nowMs)) },
  }
})

route('GET', '/parking/reports/revenue', ({ req, db }) => {
  const { societyId } = ctx(db, req)
  const range = reportRange(req)
  const currency = settingsOf(db, societyId).currency
  const startIso = new Date(range.start).toISOString()
  const endIso = new Date(range.end).toISOString()
  const payments = db.parking.payments.filter((p) => p.societyId === societyId)
  const collectedRows = payments.filter((p) => (p.status === 'PAID' || p.status === 'REFUNDED') && p.paidAt && p.paidAt >= startIso && p.paidAt < endIso)
  const sum = (rows: PaymentRow[]) => rows.reduce((s, p) => s + p.amountPaise, 0)
  const collected = sum(collectedRows)
  const refunded = sum(payments.filter((p) => p.status === 'REFUNDED' && p.refundedAt && p.refundedAt >= startIso && p.refundedAt < endIso))
  const waived = sum(payments.filter((p) => p.status === 'WAIVED' && p.paidAt && p.paidAt >= startIso && p.paidAt < endIso))
  const pending = payments.filter((p) => p.status === 'PENDING')
  const group = (key: (p: PaymentRow) => string) => {
    const map = new Map<string, PaymentRow[]>()
    for (const p of collectedRows) map.set(key(p), [...(map.get(key(p)) ?? []), p])
    return [...map.entries()].map(([k, rows]) => ({ key: k, amount: moneyOrZero(sum(rows), currency), count: rows.length }))
  }
  const byDay = group((p) => toLocalDateString(new Date(p.paidAt!))).sort((a, b) => a.key.localeCompare(b.key))
  return {
    from: range.from,
    to: range.to,
    currency,
    collected: moneyOrZero(collected, currency),
    collectedCount: collectedRows.length,
    refunded: moneyOrZero(refunded, currency),
    waived: moneyOrZero(waived, currency),
    net: moneyOrZero(collected - refunded, currency),
    pendingAmount: moneyOrZero(sum(pending), currency),
    pendingCount: pending.length,
    byMethod: group((p) => p.method ?? 'UNKNOWN').sort((a, b) => Number(b.amount.amount) - Number(a.amount.amount)),
    byPurpose: group((p) => p.purpose).sort((a, b) => Number(b.amount.amount) - Number(a.amount.amount)),
    daily: byDay,
    monthly: group((p) => toLocalDateString(new Date(p.paidAt!)).slice(0, 7)).sort((a, b) => a.key.localeCompare(b.key)),
  }
})
