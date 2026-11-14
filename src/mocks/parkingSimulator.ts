// DEVELOPMENT ONLY. Simulates the guard app at the Greenwood gate (vehicle entries, exits and gate payments) and the
// backend's ParkingJobs (expiry), so the dashboard's polling parking views change while you watch.

import type { MockDb } from './db'
import type { PaymentRow, SessionRow } from './parkingDb'
import { isLive, issueReceipt, sessionMoney, settingsOf, slotState } from './parkingModel'
import { newId } from './prng'

const LETTERS = 'ABCDEFGHJKLMNPRSTUVWXYZ'

function pick<T>(items: T[]): T | undefined {
  return items[Math.floor(Math.random() * items.length)]
}

/** ParkingJobs: requests past their window and allocations / permits past validUntil expire. */
export function runParkingJobs(db: MockDb, nowMs = Date.now()) {
  const nowIso = new Date(nowMs).toISOString()
  for (const r of db.parking.requests) {
    if (r.status === 'PENDING' && r.validUntil && r.validUntil < nowIso) r.status = 'EXPIRED'
  }
  for (const a of db.parking.allocations) {
    if ((a.status === 'ACTIVE' || a.status === 'SUSPENDED') && a.validUntil && a.validUntil < nowIso) {
      a.status = 'EXPIRED'
      a.endReason ??= 'Ended on schedule'
    }
  }
  for (const p of db.parking.permits) {
    if ((p.status === 'ACTIVE' || p.status === 'SUSPENDED') && p.validUntil && p.validUntil < nowIso) p.status = 'EXPIRED'
  }
}

export function simulateParking(db: MockDb, nowMs = Date.now()) {
  if (!db.parking) return
  runParkingJobs(db, nowMs)
  if (nowMs < db.parking.nextSimulationAt) return
  db.parking.nextSimulationAt = nowMs + 30_000 + Math.floor(Math.random() * 30_000)
  const society = db.societies.find((s) => s.code === 'GREENWOOD')
  if (!society) return
  const guard = db.guards.find((g) => g.societyId === society.id && g.status === 'ACTIVE' && g.onDuty && g.permissions.includes('VEHICLE_ENTRY'))
  const assignment = guard ? db.assignments.find((a) => a.guardId === guard.id && a.active) : undefined
  if (!guard || !assignment) return
  const guardName = db.users.find((u) => u.id === guard.userId)?.name ?? 'Security'
  const at = new Date(nowMs).toISOString()
  const sessions = db.parking.sessions.filter((s) => s.societyId === society.id)
  const roll = Math.random()

  // A resident car with a live allocation comes in.
  if (roll < 0.35) {
    const candidates = db.parking.allocations.filter((a) => a.societyId === society.id && a.status === 'ACTIVE' && a.vehicleId && isLive(a) && !sessions.some((s) => s.status === 'ACTIVE' && (s.vehicleId === a.vehicleId || s.slotId === a.slotId)))
    const allocation = pick(candidates)
    const vehicle = allocation && db.parking.vehicles.find((v) => v.id === allocation.vehicleId && v.registrationStatus === 'APPROVED' && v.active)
    if (allocation && vehicle) {
      const permit = db.parking.permits.find((p) => p.allocationId === allocation.id && p.status === 'ACTIVE')
      db.parking.sessions.push(newSession({ societyId: society.id, vehicleNumber: vehicle.registrationNumber, vehicleType: vehicle.vehicleType, category: vehicle.category, vehicleId: vehicle.id, flatId: vehicle.flatId, slotId: allocation.slotId, permitId: permit?.id ?? null, entryAt: at, entryGateId: assignment.gateId, recordedBy: guardName }))
      return
    }
  }
  // A resident vehicle leaves.
  if (roll < 0.65) {
    const leaving = pick(sessions.filter((s) => s.status === 'ACTIVE' && s.category === 'RESIDENT' && nowMs - Date.parse(s.entryAt) > 30 * 60_000))
    if (leaving) {
      Object.assign(leaving, { status: 'COMPLETED', exitAt: at, exitGateId: assignment.gateId, exitRecordedBy: guardName })
      return
    }
  }
  // Paid parking: a car leaves after paying at the gate, or a new one comes in.
  if (!settingsOf(db, society.id).paidParkingEnabled) return
  const paidOut = pick(sessions.filter((s) => s.status === 'ACTIVE' && s.rateId && nowMs - Date.parse(s.entryAt) > 45 * 60_000))
  if (paidOut && Math.random() < 0.5) {
    const m = sessionMoney(db, paidOut, nowMs)
    if (m && m.outstanding > 0) {
      // Final charge at exit, paid at the gate, then the receipt (issued before the payment is applied).
      Object.assign(paidOut, { status: 'COMPLETED', exitAt: at, exitGateId: assignment.gateId, exitRecordedBy: guardName, finalPaise: m.due })
      const method = Math.random() < 0.5 ? 'CASH' : 'UPI_AT_GATE'
      const p: PaymentRow = {
        id: newId(), societyId: society.id, status: 'PAID', amountPaise: m.outstanding, currency: settingsOf(db, society.id).currency, method, purpose: 'SESSION',
        sessionId: paidOut.id, permitId: null, flatId: paidOut.flatId, vehicleNumber: paidOut.vehicleNumber, description: `Parking session · ${paidOut.vehicleNumber}`, reference: null, payerName: null,
        createdAt: at, paidAt: at, refundedAt: null, recordedBy: guardName, confirmedBy: guardName, statusReason: null, receiptId: null,
        history: [
          { type: 'CREATED', status: 'PENDING', amountPaise: m.outstanding, method, reference: null, reason: null, actor: guardName, at },
          { type: 'CONFIRMED', status: 'PAID', amountPaise: m.outstanding, method, reference: null, reason: null, actor: guardName, at },
        ],
      }
      db.parking.payments.push(p)
      issueReceipt(db, p, guardName, at)
      paidOut.paidPaise += p.amountPaise
      return
    }
  }
  const rate = db.parking.rates.find((r) => r.societyId === society.id && r.active && r.appliesTo === 'PUBLIC' && r.vehicleType === 'CAR')
  const slot = pick(db.parking.slots.filter((s) => s.societyId === society.id && s.usage === 'PAID' && s.vehicleType === 'CAR' && slotState(db, s, nowMs).status === 'AVAILABLE'))
  if (rate && slot) {
    const number = `MH${String(10 + Math.floor(Math.random() * 38))}${LETTERS[Math.floor(Math.random() * 23)]}${LETTERS[Math.floor(Math.random() * 23)]}${1000 + Math.floor(Math.random() * 9000)}`
    db.parking.sessions.push(newSession({ societyId: society.id, vehicleNumber: number, vehicleType: 'CAR', category: 'PAID', rateId: rate.id, slotId: slot.id, entryAt: at, entryGateId: assignment.gateId, recordedBy: guardName }))
  }
}

function newSession(s: Partial<SessionRow> & Pick<SessionRow, 'societyId' | 'vehicleNumber' | 'vehicleType' | 'category' | 'entryAt'>): SessionRow {
  return {
    id: newId(), vehicleId: null, visitorId: null, visitorName: null, flatId: null, slotId: null, permitId: null, entryGateId: null, exitGateId: null, exitAt: null, cancelledAt: null,
    cancelReason: null, validUntil: null, status: 'ACTIVE', rateId: null, finalPaise: null, paidPaise: 0, recordedBy: null, exitRecordedBy: null, emergencyOverride: false,
    overrideReason: null, parkingRequestId: null, ...s,
  }
}
