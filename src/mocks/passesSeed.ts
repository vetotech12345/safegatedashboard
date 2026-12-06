// DEVELOPMENT ONLY. Fictional gate passes and kid exit passes over the last 30 days plus a few current ones.
// Greenwood gets enough history for every filter combination; Lakeview a few (tenant isolation); other societies
// none (empty state). Children other than the seeded family member are invented names.

import type { GatePassPurpose, GatePassStatus, KidPassStatus } from '@/features/passes/types'
import type { MockDb } from './db'
import type { GatePassRow, KidPassRow } from './passesDb'
import { createRandom, type Random } from './prng'

const HOUR = 3_600_000
const DAY = 24 * HOUR

const ITEMS: Record<GatePassPurpose, string[]> = {
  SHIFTING: ['Carton box', 'Study table', 'Sofa', 'Washing machine', 'Bed frame', 'Wardrobe'],
  REPAIR: ['Television', 'Microwave', 'Air conditioner', 'Laptop', 'Mixer grinder'],
  SALE: ['Bicycle', 'Dining table', 'Refrigerator', 'Bookshelf'],
  DONATION: ['Bag of clothes', 'Books', 'Toys', 'Old blankets'],
  OTHER: ['Suitcase', 'Plant pots', 'Musical keyboard'],
}
const CARRIERS = ['Raju (Shree Packers)', 'Sunil (QuickFix Repairs)', 'Imran (Agarwal Movers)', 'Kishore', 'Lakshmi (NGO volunteer)', 'Deepak (OLX buyer)']
const CHILDREN = ['Kabir', 'Anaya', 'Vihaan', 'Myra', 'Arnav', 'Sara', 'Reyansh', 'Ira']
const COMPANIONS = ['Driver Ramu', 'Grandmother', 'Tuition teacher', 'Neighbour aunty']
const NOTES = ['Tuition', 'Cricket coaching', 'Birthday party in D-wing', 'Swimming class', null]

function pickStatus<T extends string>(rnd: Random, weights: [T, number][]): T {
  const total = weights.reduce((s, [, w]) => s + w, 0)
  let r = rnd.next() * total
  for (const [value, w] of weights) if ((r -= w) < 0) return value
  return weights[0][0]
}

export function seedPasses(db: MockDb, now: Date) {
  const rnd = createRandom(20261202)
  const nowMs = now.getTime()
  const iso = (ms: number) => new Date(ms).toISOString()

  for (const [code, gateCount, kidCount] of [['GREENWOOD', 40, 30], ['LAKEVIEW', 3, 3]] as const) {
    const society = db.societies.find((s) => s.code === code)
    if (!society) continue
    const residencies = db.residencies.filter((r) => r.societyId === society.id && r.status === 'ACTIVE')
    const gates = db.gates.filter((g) => g.societyId === society.id && g.status === 'ACTIVE')
    const guards = db.guards.filter((g) => g.societyId === society.id).map((g) => db.users.find((u) => u.id === g.userId)?.name ?? 'Security')
    if (!residencies.length || !gates.length) continue
    const resident = () => {
      const r = rnd.pick(residencies)
      const u = db.users.find((x) => x.id === r.userId)!
      return { flatId: r.flatId, name: u.name ?? 'Resident', mobile: u.mobile }
    }
    const guard = () => (guards.length ? rnd.pick(guards) : 'Security')
    const usedCodes = new Set<string>()
    const passCode = () => {
      for (;;) {
        const c = String(rnd.int(100000, 999999))
        if (!usedCodes.has(c)) return usedCodes.add(c), c
      }
    }

    // ------------------------------------------------------------ gate passes
    for (let i = 0; i < gateCount; i++) {
      // Most in the past 30 days; the last few are current (valid now or later today/tomorrow).
      const current = i >= gateCount - Math.max(1, Math.round(gateCount / 10))
      const start = current ? nowMs + rnd.int(-2, 20) * HOUR : nowMs - rnd.int(1, 30) * DAY + rnd.int(8, 18) * HOUR
      const end = start + rnd.int(2, 12) * HOUR
      const purpose = rnd.pick(Object.keys(ITEMS) as GatePassPurpose[])
      const by = resident()
      const status: GatePassStatus = current ? 'ACTIVE' : pickStatus(rnd, [['EXITED', 7], ['REJECTED', 1], ['CANCELLED', 1], ['EXPIRED', 1]])
      const gate = rnd.pick(gates)
      const checkedAt = status === 'EXITED' || status === 'REJECTED' ? iso(start + rnd.int(10, 90) * 60_000) : null
      const items = Array.from({ length: rnd.int(1, 3) }, () => ({ name: rnd.pick(ITEMS[purpose]), quantity: rnd.int(1, 6) }))
      const row: GatePassRow = {
        id: rnd.uuid(), societyId: society.id, flatId: by.flatId, code: passCode(), purpose,
        items: items.filter((it, idx) => items.findIndex((x) => x.name === it.name) === idx),
        carrierName: rnd.pick(CARRIERS), carrierMobile: `98${rnd.int(10_000_000, 99_999_999)}`, vehicleNumber: purpose === 'SHIFTING' ? `MH12 KT ${rnd.int(1000, 9999)}` : null,
        validFrom: iso(start), validUntil: iso(end), status,
        createdByName: by.name, createdByMobile: by.mobile, createdAt: iso(start - rnd.int(2, 48) * HOUR),
        checkedAt, checkedBy: checkedAt ? guard() : null, gateId: checkedAt ? gate.id : null,
        rejectionReason: status === 'REJECTED' ? rnd.pick(['Items do not match the pass', 'Carrier name does not match', 'Extra items not on the pass']) : null,
        history: [],
      }
      row.history.push({ title: 'Pass created', at: row.createdAt, actor: by.name, status: 'ACTIVE', description: null })
      if (checkedAt) row.history.push({ title: status === 'EXITED' ? `Allowed out at ${gate.name}` : `Stopped at ${gate.name}`, at: checkedAt, actor: row.checkedBy, status, description: row.rejectionReason })
      db.passes.gatePasses.push(row)
    }

    // ------------------------------------------------------------ kid exit passes
    const family = db.family.filter((f) => residencies.some((r) => r.flatId === f.flatId) && (f.relation === 'Son' || f.relation === 'Daughter'))
    for (let i = 0; i < kidCount; i++) {
      const current = i >= kidCount - 3
      const start = current ? nowMs + (i - kidCount + 2) * 2 * HOUR : nowMs - rnd.int(1, 30) * DAY + rnd.int(9, 17) * HOUR
      const end = start + rnd.int(1, 4) * HOUR
      const known = family.length && rnd.chance(0.3) ? rnd.pick(family) : null
      const flatId = known?.flatId ?? resident().flatId
      const parent = db.residencies.find((r) => r.flatId === flatId && r.status === 'ACTIVE')
      const parentUser = parent ? db.users.find((u) => u.id === parent.userId) : undefined
      // Current: two children out (windows started 2 h ago and now), one allowed out later.
      const status: KidPassStatus = current ? (start <= nowMs ? 'EXITED' : 'ACTIVE') : pickStatus(rnd, [['RETURNED', 8], ['CANCELLED', 1], ['EXPIRED', 1]])
      const gate = rnd.pick(gates)
      const exitAt = status === 'EXITED' || status === 'RETURNED' ? iso(Math.min(start + rnd.int(5, 30) * 60_000, nowMs - 60_000)) : null
      const returnAt = status === 'RETURNED' ? iso(end - rnd.int(0, 30) * 60_000) : null
      const companion = rnd.chance(0.5) ? rnd.pick(COMPANIONS) : null
      const row: KidPassRow = {
        id: rnd.uuid(), societyId: society.id, flatId, childMemberId: known?.id ?? rnd.uuid(), childName: known?.name ?? `${rnd.pick(CHILDREN)} ${(parentUser?.name ?? 'Resident').split(' ').slice(-1)[0]}`,
        validFrom: iso(start), validUntil: iso(end), status,
        createdByName: parentUser?.name ?? 'Resident', createdByMobile: parentUser?.mobile ?? null, createdAt: iso(start - rnd.int(1, 24) * HOUR),
        companion, note: rnd.pick(NOTES),
        exitAt, exitGateId: exitAt ? gate.id : null, exitRecordedBy: exitAt ? guard() : null,
        returnAt, returnRecordedBy: returnAt ? guard() : null,
        history: [],
      }
      row.history.push({ title: 'Pass created', at: row.createdAt, actor: row.createdByName, status: 'ACTIVE', description: null })
      if (exitAt) row.history.push({ title: `Left through ${gate.name}`, at: exitAt, actor: row.exitRecordedBy, status: 'EXITED', description: companion ? `With ${companion}` : 'Alone' })
      if (returnAt) row.history.push({ title: 'Returned', at: returnAt, actor: row.returnRecordedBy, status: 'RETURNED', description: null })
      db.passes.kidPasses.push(row)
    }
  }
}
