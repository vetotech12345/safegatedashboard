// DEVELOPMENT ONLY. Mock of the PROPOSED emergency-alerts API (Flutter docs/API_INTEGRATION.md § SOS), admin side.
// Admin read access and admin acknowledge / resolve are themselves proposals (docs/audit-dashboard.md C5): the
// Flutter contract gives those actions to guards only. Resolve requires a note here (the guard contract makes it
// optional), matching the dashboard's rule.

import type { EmergencyAlert } from '@/features/sos/types'
import { adminContext, audit, flatRef, flatResidentIds, inScope, notify } from '../context'
import type { MockDb } from '../db'
import { bodyOf, fail, paginate, pageParams, route } from '../http'
import type { EmergencyAlertRow } from '../sosDb'
import { trimToNull, Validator } from '../validate'

const NOT_FOUND: [string, string] = ['EMERGENCY_ALERT_NOT_FOUND', 'This alert no longer exists.']
const OPEN = new Set(['RAISED', 'ACKNOWLEDGED', 'RESPONDING'])

function toAlert(db: MockDb, a: EmergencyAlertRow): EmergencyAlert {
  return {
    id: a.id,
    category: a.category,
    status: a.status,
    flat: flatRef(db, a.flatId),
    raisedBy: { name: a.raisedByName, mobile: a.raisedByMobile },
    raisedAt: a.raisedAt,
    note: a.note,
    acknowledgedBy: a.acknowledgedByName ? { name: a.acknowledgedByName, mobile: a.acknowledgedByMobile } : null,
    acknowledgedAt: a.acknowledgedAt,
    closedAt: a.closedAt,
    closingNote: a.closingNote,
    notifiedFamily: [...a.notifiedFamily],
    history: a.history.map((h) => ({ ...h })),
  }
}

function closedConflict(a: EmergencyAlertRow) {
  return fail.conflict('ALERT_CLOSED', a.status === 'CANCELLED' ? 'The resident cancelled this alert.' : 'This alert is already resolved.')
}

route('GET', '/emergency-alerts', ({ req, db }) => {
  const { societyId } = adminContext(db, req)
  const { page, size } = pageParams(req)
  const active = req.query.active
  const rows = db.sos.alerts
    .filter((a) => a.societyId === societyId)
    .filter((a) => (active === 'true' ? OPEN.has(a.status) : active === 'false' ? !OPEN.has(a.status) : true))
    .sort((a, b) => b.raisedAt.localeCompare(a.raisedAt)) // newest first
  const result = paginate(rows, page, size)
  return { ...result, content: result.content.map((a) => toAlert(db, a)) }
})

route('GET', '/emergency-alerts/:id', ({ req, db }) => {
  const { societyId } = adminContext(db, req)
  return toAlert(db, inScope(db.sos.alerts.find((a) => a.id === req.params.id), societyId, NOT_FOUND))
})

route('POST', '/emergency-alerts/:id/acknowledge', ({ req, db }) => {
  const { user, societyId } = adminContext(db, req)
  const a = inScope(db.sos.alerts.find((x) => x.id === req.params.id), societyId, NOT_FOUND)
  if (!OPEN.has(a.status)) throw closedConflict(a)
  if (a.status !== 'RAISED') throw fail.conflict('ALERT_ALREADY_ACKNOWLEDGED', `${a.acknowledgedByName ?? 'Someone'} already acknowledged this alert.`)
  const at = new Date().toISOString()
  const name = user.name ?? 'Society office'
  Object.assign(a, { status: 'ACKNOWLEDGED', acknowledgedByName: name, acknowledgedByMobile: user.mobile, acknowledgedAt: at })
  a.history.push({ title: 'Acknowledged by the society office', at, actor: name, status: 'ACKNOWLEDGED', description: null })
  notify(db, flatResidentIds(db, [a.flatId]), 'EMERGENCY_ALERT_UPDATE', 'Your SOS was acknowledged', `${name} is handling it.`, 'EMERGENCY_ALERT', a.id)
  audit(db, societyId, user, 'EMERGENCY_ALERT_ACKNOWLEDGED', 'EMERGENCY_ALERT', a.id, `Acknowledged SOS from ${flatRef(db, a.flatId).label}`)
  return toAlert(db, a)
})

route('POST', '/emergency-alerts/:id/resolve', ({ req, db }) => {
  const { user, societyId } = adminContext(db, req)
  const a = inScope(db.sos.alerts.find((x) => x.id === req.params.id), societyId, NOT_FOUND)
  const body = bodyOf<{ note: string }>(req)
  new Validator().required(trimToNull(body.note), 'note', 'Say how the alert was resolved').maxLength(body.note, 200, 'note').done()
  if (!OPEN.has(a.status)) throw closedConflict(a)
  const at = new Date().toISOString()
  const name = user.name ?? 'Society office'
  const note = trimToNull(body.note)
  Object.assign(a, { status: 'RESOLVED', closedAt: at, closingNote: note })
  a.history.push({ title: 'Resolved by the society office', at, actor: name, status: 'RESOLVED', description: note })
  notify(db, flatResidentIds(db, [a.flatId]), 'EMERGENCY_ALERT_UPDATE', 'Your SOS was resolved', note ?? '', 'EMERGENCY_ALERT', a.id)
  audit(db, societyId, user, 'EMERGENCY_ALERT_RESOLVED', 'EMERGENCY_ALERT', a.id, `Resolved SOS from ${flatRef(db, a.flatId).label}`)
  return toAlert(db, a)
})
