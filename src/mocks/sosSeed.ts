// DEVELOPMENT ONLY. Fictional SOS alerts, plus the scenario that raises a new one later (arrival / banner / sound).
// Greenwood gets open alerts in two states and some closed history; Lakeview one open alert (tenant isolation);
// the other societies none (empty state). Names come from the seeded residents.

import type { EmergencyCategory } from '@/features/sos/types'
import { flatRef, notify, societyAdminIds } from './context'
import type { MockDb } from './db'
import { createRandom, newId } from './prng'
import type { EmergencyAlertRow } from './sosDb'

const OPEN = new Set(['RAISED', 'ACKNOWLEDGED', 'RESPONDING'])

function residentOf(db: MockDb, societyId: string, index: number) {
  const residencies = db.residencies.filter((r) => r.societyId === societyId && r.status === 'ACTIVE')
  if (!residencies.length) return null
  const r = residencies[index % residencies.length]
  const user = db.users.find((u) => u.id === r.userId)
  return user ? { flatId: r.flatId, user } : null
}

function familyNames(db: MockDb, flatId: string, exceptUserId: string): string[] {
  return db.residencies
    .filter((r) => r.flatId === flatId && r.status === 'ACTIVE' && r.userId !== exceptUserId)
    .map((r) => db.users.find((u) => u.id === r.userId)?.name)
    .filter((n): n is string => !!n)
}

function newAlert(db: MockDb, id: string, societyId: string, residentIndex: number, category: EmergencyCategory, raisedAt: string, note: string | null): EmergencyAlertRow | null {
  const resident = residentOf(db, societyId, residentIndex)
  if (!resident) return null
  const name = resident.user.name ?? 'Resident'
  return {
    id, societyId, flatId: resident.flatId, category, status: 'RAISED',
    raisedByUserId: resident.user.id, raisedByName: name, raisedByMobile: resident.user.mobile, raisedAt, note,
    acknowledgedByName: null, acknowledgedByMobile: null, acknowledgedAt: null, closedAt: null, closingNote: null,
    notifiedFamily: familyNames(db, resident.flatId, resident.user.id),
    history: [{ title: 'SOS raised', at: raisedAt, actor: name, status: 'RAISED', description: note }],
  }
}

export function seedSos(db: MockDb, now: Date) {
  const rnd = createRandom(20261130)
  const nowMs = now.getTime()
  const ago = (minutes: number) => new Date(nowMs - minutes * 60_000).toISOString()
  const gw = db.societies.find((s) => s.code === 'GREENWOOD')
  const lv = db.societies.find((s) => s.code === 'LAKEVIEW')
  const guard = gw ? db.guards.find((g) => g.societyId === gw.id && g.status === 'ACTIVE') : undefined
  const guardUser = guard ? db.users.find((u) => u.id === guard.userId) : undefined
  const guardName = guardUser?.name ?? 'Main gate security'

  const rows: EmergencyAlertRow[] = []
  const add = (row: EmergencyAlertRow | null) => row && rows.push(row)

  if (gw) {
    add(newAlert(db, rnd.uuid(), gw.id, 3, 'MEDICAL', ago(3), 'Father feeling dizzy, needs help to the car'))
    const lift = newAlert(db, rnd.uuid(), gw.id, 11, 'LIFT_STUCK', ago(12), 'Stuck between 6th and 7th floor, tower B')
    if (lift) {
      Object.assign(lift, { status: 'ACKNOWLEDGED', acknowledgedByName: guardName, acknowledgedByMobile: guardUser?.mobile ?? null, acknowledgedAt: ago(10) })
      lift.history.push({ title: 'Acknowledged', at: ago(10), actor: guardName, status: 'ACKNOWLEDGED', description: null })
      add(lift)
    }
    // Closed history (never on the monitor, but the contract returns it with active=false).
    const fire = newAlert(db, rnd.uuid(), gw.id, 7, 'FIRE', ago(60 * 26), 'Smoke from the kitchen')
    if (fire) {
      Object.assign(fire, { status: 'RESOLVED', acknowledgedByName: guardName, acknowledgedAt: ago(60 * 26 - 1), closedAt: ago(60 * 25), closingNote: 'Gas stove left on. Switched off, flat ventilated.' })
      fire.history.push({ title: 'Resolved', at: ago(60 * 25), actor: guardName, status: 'RESOLVED', description: fire.closingNote })
      add(fire)
    }
    const cancelled = newAlert(db, rnd.uuid(), gw.id, 15, 'SECURITY', ago(60 * 50), null)
    if (cancelled) {
      Object.assign(cancelled, { status: 'CANCELLED', closedAt: ago(60 * 50 - 2), closingNote: 'Pressed by mistake' })
      add(cancelled)
    }
  }
  if (lv) add(newAlert(db, rnd.uuid(), lv.id, 1, 'SECURITY', ago(6), 'Unknown person on the terrace'))
  db.sos.alerts = rows
}

/**
 * Scenario: a resident of `societyId` raises an alert `afterMs` from now. The simulator creates it on the first API
 * call after that time (tests drive this with fake timers; the monitor's 10 s poll is that API call).
 */
export function scheduleEmergencyAlert(db: MockDb, options: { societyId: string; afterMs: number; category?: EmergencyCategory; note?: string | null }) {
  db.sos.scheduled.push({ societyId: options.societyId, at: Date.now() + options.afterMs, category: options.category ?? 'MEDICAL', note: options.note ?? null })
}

/** Called on every mock request: raises scheduled alerts that are due. */
export function simulateSos(db: MockDb, now: number) {
  const due = db.sos.scheduled.filter((s) => s.at <= now)
  if (!due.length) return
  db.sos.scheduled = db.sos.scheduled.filter((s) => s.at > now)
  for (const s of due) {
    // A flat with an open alert cannot raise another (409 in the contract), so pick the first flat without one.
    const busy = new Set(db.sos.alerts.filter((a) => a.societyId === s.societyId && OPEN.has(a.status)).map((a) => a.flatId))
    let row: EmergencyAlertRow | null = null
    for (let i = 0; i < 50 && !row; i++) {
      const candidate = newAlert(db, newId(), s.societyId, i, s.category, new Date(now).toISOString(), s.note)
      if (candidate && !busy.has(candidate.flatId)) row = candidate
    }
    if (!row) continue
    db.sos.alerts.push(row)
    notify(db, societyAdminIds(db, s.societyId), 'EMERGENCY_ALERT', `SOS from ${flatRef(db, row.flatId).label}`, `${row.raisedByName} raised a ${row.category.toLowerCase().replace('_', ' ')} alert.`, 'EMERGENCY_ALERT', row.id)
  }
}
