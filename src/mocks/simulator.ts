// DEVELOPMENT ONLY. Simulates the mobile app side (guard registers, resident decides, guard records
// entry/exit) so the dashboard's polling views change while you watch. Runs lazily on API calls.

import { toLocalDateString } from '@/utils/format'
import { flatRef } from './context'
import type { MockDb, VisitorRow } from './db'
import { simulateParking } from './parkingSimulator'
import { simulateSos } from './sosSeed'
import { newId } from './prng'

const NAMES = ['Vikram Iyer', 'Ritu Saxena', 'Kabir Khanna', 'Anita Desai', 'Rajesh Nambiar', 'Pallavi Joshi', 'Sameer Bhatt', 'Gauri Kulkarni']
const PURPOSES = ['Family visit', 'Personal visit', 'AC servicing', 'Cab pickup', 'Meeting']

function pick<T>(items: T[]): T {
  return items[Math.floor(Math.random() * items.length)]
}

function residentName(db: MockDb, flatId: string) {
  const r = db.residencies.find((x) => x.flatId === flatId && x.status === 'ACTIVE')
  return r ? (db.users.find((u) => u.id === r.userId)?.name ?? 'Resident') : 'Resident'
}

function onDutyGuard(db: MockDb, societyId: string) {
  const guard = db.guards.find((g) => g.societyId === societyId && g.status === 'ACTIVE' && g.onDuty)
  if (!guard) return null
  const assignment = db.assignments.find((a) => a.guardId === guard.id && a.active)
  const gate = assignment ? db.gates.find((g) => g.id === assignment.gateId) : undefined
  return gate ? { guard, gate, name: db.users.find((u) => u.id === guard.userId)?.name ?? 'Security' } : null
}

export function simulate(db: MockDb, now = Date.now()) {
  simulateParking(db, now)
  simulateSos(db, now)
  if (now < db.nextSimulationAt) return
  db.nextSimulationAt = now + 35_000 + Math.floor(Math.random() * 25_000)
  const society = db.societies.find((s) => s.code === 'GREENWOOD')
  if (!society) return
  const desk = onDutyGuard(db, society.id)
  if (!desk) return
  const at = new Date(now).toISOString()
  const visitors = db.visitors.filter((v) => v.societyId === society.id && v.source === 'WALK_IN')

  const pending = visitors.find((v) => v.approvalStatus === 'PENDING' && now - Date.parse(v.requestedAt) > 30_000)
  if (pending) {
    const resident = residentName(db, pending.flatId)
    if (Math.random() < 0.85) {
      Object.assign(pending, { approvalStatus: 'APPROVED', decidedAt: at, decidedBy: resident })
      pending.history.push({ title: 'Approved by resident', at, actor: resident, status: 'APPROVED', description: null })
    } else {
      Object.assign(pending, { approvalStatus: 'REJECTED', decidedAt: at, decidedBy: resident, rejectionReason: 'Not at home' })
      pending.history.push({ title: 'Rejected by resident', at, actor: resident, status: 'REJECTED', description: 'Not at home' })
    }
    return
  }
  const waiting = visitors.find((v) => v.approvalStatus === 'APPROVED' && v.movementStatus === 'NOT_ENTERED' && toLocalDateString(new Date(v.requestedAt)) === toLocalDateString(new Date(now)))
  if (waiting) {
    Object.assign(waiting, { movementStatus: 'INSIDE', entryAt: at })
    waiting.history.push({ title: 'Entered the premises', at, actor: desk.name, status: 'CHECKED_IN', description: null })
    return
  }
  const inside = visitors.filter((v) => v.movementStatus === 'INSIDE' && now - Date.parse(v.entryAt!) > 10 * 60_000)
  if (inside.length > 3 || (inside.length && Math.random() < 0.4)) {
    const v = inside[0]
    Object.assign(v, { movementStatus: 'EXITED', exitAt: at })
    v.history.push({ title: 'Exited the premises', at, actor: desk.name, status: 'CHECKED_OUT', description: null })
    return
  }
  // A new walk-in arrives at the gate.
  const flats = db.residencies.filter((r) => r.societyId === society.id && r.status === 'ACTIVE').map((r) => r.flatId)
  if (!flats.length) return
  const flatId = pick(flats)
  const row: VisitorRow = {
    id: newId(), societyId: society.id, name: pick(NAMES), mobile: `98${Math.floor(10_000_000 + Math.random() * 89_999_999)}`, type: 'GUEST',
    flatId, gateId: desk.gate.id, purpose: pick(PURPOSES), approvalStatus: 'PENDING', movementStatus: 'NOT_ENTERED', source: 'WALK_IN',
    requestedAt: at, decidedAt: null, decidedBy: null, rejectionReason: null, entryAt: null, exitAt: null, vehicleNumber: null,
    createdBy: desk.name, createdByGuardId: desk.guard.id, passCode: null, validFrom: null, validUntil: null, guestCount: 1, notes: null,
    history: [{ title: `Request created at ${desk.gate.name}`, at, actor: desk.name, status: 'PENDING', description: `For ${flatRef(db, flatId).label}` }],
  }
  db.visitors.push(row)
}
