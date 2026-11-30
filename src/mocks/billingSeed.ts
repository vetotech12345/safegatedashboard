// DEVELOPMENT ONLY. Fictional maintenance billing. Greenwood: rates plus bills for the previous four months with a
// realistic mix of paid, partly paid and unpaid bills (so the defaulters report has every ageing bucket); the current
// month is NOT generated, so an admin can preview and generate it. Lakeview: rates and one month. Other societies:
// no rates (the "set the rates first" state).

import { addMonths, periodOf } from '@/features/billing/period'
import type { PaymentMode } from '@/features/billing/types'
import type { RateConfigRow } from './billingDb'
import { balancePaise, billableFlats, createBill } from './billingModel'
import type { MockDb } from './db'
import { createRandom } from './prng'

const MODES: PaymentMode[] = ['UPI', 'UPI', 'BANK_TRANSFER', 'CASH', 'CHEQUE', 'CARD']

export function seedBilling(db: MockDb, now: Date) {
  const rnd = createRandom(20261204)
  const current = periodOf(now)

  const plans: [string, number, [number, number][]][] = [
    // society, months back, per month [paid %, partly paid %] (the rest stays unpaid)
    ['GREENWOOD', 4, [[60, 15], [80, 10], [90, 5], [95, 0]]],
    ['LAKEVIEW', 1, [[70, 10]]],
  ]
  for (const [code, months, mix] of plans) {
    const society = db.societies.find((s) => s.code === code)
    if (!society) continue
    const admin = db.users.find((u) => u.id === db.memberships.find((m) => m.societyId === society.id && m.role === 'SOCIETY_ADMIN')?.userId)?.name ?? 'Society office'
    const config: RateConfigRow = {
      societyId: society.id,
      components: [
        { code: 'MAINT', name: 'Maintenance', basis: 'PER_SQFT', ratePaise: 300 },
        { code: 'SINKING', name: 'Sinking fund', basis: 'PER_FLAT', ratePaise: 50000 },
        { code: 'WATER', name: 'Water charges', basis: 'PER_FLAT', ratePaise: 35000 },
      ],
      dueDay: 10,
      updatedAt: new Date(now.getTime() - 200 * 86_400_000).toISOString(),
      updatedByName: admin,
    }
    db.billing.configs.push(config)

    for (let back = months; back >= 1; back--) {
      const period = addMonths(current, -back)
      const [paidPct, partPct] = mix[back - 1]
      const issuedAt = new Date(`${period}-01T04:30:00Z`).toISOString()
      for (const flat of billableFlats(db, society.id)) {
        const bill = createBill(db, config, flat, period, issuedAt)
        const roll = rnd.int(1, 100)
        if (roll <= paidPct + partPct) {
          const full = roll <= paidPct
          // Partial payments are whole rupees, at most the balance minus ₹100.
          const amountPaise = full ? bill.totalPaise : rnd.int(1, Math.floor(bill.totalPaise / 100) - 100) * 100
          const mode = rnd.pick(MODES)
          const paidOn = `${period}-${String(rnd.int(2, 18)).padStart(2, '0')}`
          bill.payments.push({
            id: rnd.uuid(), amountPaise, mode, reference: mode === 'CASH' ? null : `${mode === 'CHEQUE' ? 'CHQ' : 'TXN'}${rnd.int(100000, 999999)}`,
            paidOn, recordedByName: admin, recordedAt: new Date(`${paidOn}T06:00:00Z`).toISOString(),
          })
          if (balancePaise(bill) < 0) throw new Error('seed: overpaid bill')
        }
        db.billing.bills.push(bill)
      }
    }
  }
}
