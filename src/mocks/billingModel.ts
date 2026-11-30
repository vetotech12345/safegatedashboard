// DEVELOPMENT ONLY. Billing rules shared by the mock handlers and the seed: bill lines, numbering, balances and
// ageing. Integer paise throughout.

import type { Bill, BillStatus } from '@/features/billing/types'
import { fromPaise, moneyFromPaise } from '@/utils/money'
import type { BillRow, RateConfigRow } from './billingDb'
import { flatRef } from './context'
import type { FlatRow, MockDb } from './db'
import { newId } from './prng'

const DAY = 86_400_000

/** Flats that are billed: every active flat of the society. */
export const billableFlats = (db: MockDb, societyId: string) => db.flats.filter((f) => f.societyId === societyId && f.status === 'ACTIVE')

/** Lines of one flat's bill. A per-sq-ft charge is skipped (with a warning) for a flat without an area. */
export function billLines(config: RateConfigRow, flat: FlatRow, label: string): { lines: BillRow['lines']; warnings: string[] } {
  const lines: BillRow['lines'] = []
  const warnings: string[] = []
  for (const c of config.components) {
    if (c.basis === 'PER_FLAT') {
      lines.push({ code: c.code, name: c.name, description: 'Per flat', amountPaise: c.ratePaise })
    } else if (flat.areaSqft === null) {
      warnings.push(`${label} has no area; ${c.name} (per sq ft) is left out`)
    } else {
      // Paise per sq ft × sq ft; rounded half-up to the paise once (the area could be fractional).
      lines.push({ code: c.code, name: c.name, description: `${flat.areaSqft.toLocaleString('en-IN')} sq ft × ₹${fromPaise(c.ratePaise)}`, amountPaise: Math.round(c.ratePaise * flat.areaSqft) })
    }
  }
  return { lines, warnings }
}

export const dueDateOf = (period: string, dueDay: number) => `${period}-${String(dueDay).padStart(2, '0')}`

export function createBill(db: MockDb, config: RateConfigRow, flat: FlatRow, period: string, issuedAt: string): BillRow {
  const society = db.societies.find((s) => s.id === flat.societyId)!
  const counterKey = `${society.id}:${period}`
  const seq = (db.billing.counters[counterKey] = (db.billing.counters[counterKey] ?? 0) + 1)
  const { lines } = billLines(config, flat, flatRef(db, flat.id).label)
  return {
    id: newId(), societyId: society.id, flatId: flat.id, number: `${society.code}-${period}-${String(seq).padStart(4, '0')}`, period, issuedAt,
    dueDate: dueDateOf(period, config.dueDay), lines, totalPaise: lines.reduce((s, l) => s + l.amountPaise, 0), payments: [],
  }
}

export const paidPaise = (b: BillRow) => b.payments.reduce((s, p) => s + p.amountPaise, 0)
export const balancePaise = (b: BillRow) => b.totalPaise - paidPaise(b)

export function billStatus(b: BillRow): BillStatus {
  const paid = paidPaise(b)
  return paid === 0 ? 'UNPAID' : paid >= b.totalPaise ? 'PAID' : 'PARTIALLY_PAID'
}

/** Whole days from `dueDate` to `asOf` (local dates "YYYY-MM-DD"); negative when not yet due. */
export function daysOverdue(dueDate: string, asOf: string): number {
  const utc = (d: string) => {
    const [y, m, day] = d.split('-').map(Number)
    return Date.UTC(y, m - 1, day)
  }
  return Math.round((utc(asOf) - utc(dueDate)) / DAY)
}

export function toBill(db: MockDb, b: BillRow, today: string): Bill {
  const paid = paidPaise(b)
  const balance = b.totalPaise - paid
  return {
    id: b.id, number: b.number, flat: flatRef(db, b.flatId), period: b.period, issuedAt: b.issuedAt, dueDate: b.dueDate,
    lines: b.lines.map((l) => ({ code: l.code, name: l.name, description: l.description, amount: moneyFromPaise(l.amountPaise) })),
    total: moneyFromPaise(b.totalPaise), paid: moneyFromPaise(paid), balance: moneyFromPaise(balance),
    status: billStatus(b), overdue: balance > 0 && b.dueDate < today,
    payments: b.payments.map((p) => ({ id: p.id, amount: moneyFromPaise(p.amountPaise), mode: p.mode, reference: p.reference, paidOn: p.paidOn, recordedBy: p.recordedByName, recordedAt: p.recordedAt })),
  }
}
