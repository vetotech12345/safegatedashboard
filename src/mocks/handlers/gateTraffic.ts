// DEVELOPMENT ONLY. Mock of visitors/controller/VisitorController.java and deliveries/controller/DeliveryController.java
// for the admin role (read-only). Resident decisions and guard movements are simulated by ../simulator.ts.

import { adminContext, flatRef, inScope, toDelivery, toVisitor, visitorStatus } from '../context'
import type { DeliveryRow, MockDb, VisitorRow } from '../db'
import { fail, matchesQuery, paginate, pageParams, route } from '../http'

function expected(v: VisitorRow, now: number) {
  if (v.approvalStatus !== 'APPROVED' || v.movementStatus !== 'NOT_ENTERED') return false
  if (v.source === 'INVITATION' && v.validUntil && Date.parse(v.validUntil) < now) return false
  return true
}

function inVisitorScope(v: VisitorRow, scope: string | undefined, now: number) {
  switch (scope) {
    case 'PENDING':
      return v.approvalStatus === 'PENDING' && v.source === 'WALK_IN'
    case 'EXPECTED':
      return expected(v, now)
    case 'INSIDE':
      return v.movementStatus === 'INSIDE'
    default:
      return true
  }
}

function listVisitors(db: MockDb, societyId: string, query: Record<string, string>, source?: 'INVITATION') {
  const now = Date.now()
  const from = query.from ? Date.parse(query.from) : null
  return db.visitors
    .filter((v) => v.societyId === societyId)
    .filter((v) => !source || v.source === source)
    .filter((v) => inVisitorScope(v, query.scope, now))
    .filter((v) => !query.status || visitorStatus(v) === query.status)
    .filter((v) => !query.flatId || v.flatId === query.flatId)
    .filter((v) => from === null || Date.parse(v.requestedAt) >= from)
    .filter((v) => matchesQuery(query.q, v.name, v.mobile, flatRef(db, v.flatId).label, v.vehicleNumber, v.purpose))
    .sort((a, b) =>
      query.scope === 'INSIDE'
        ? (b.entryAt ?? '').localeCompare(a.entryAt ?? '')
        : source === 'INVITATION'
          ? (b.validFrom ?? b.requestedAt).localeCompare(a.validFrom ?? a.requestedAt)
          : b.requestedAt.localeCompare(a.requestedAt),
    )
}

route('GET', '/visitors', ({ req, db }) => {
  const { societyId } = adminContext(db, req)
  const { page, size } = pageParams(req)
  const result = paginate(listVisitors(db, societyId, req.query), page, size)
  return { ...result, content: result.content.map((v) => toVisitor(db, v, false)) }
})

route('GET', '/visitor-invitations', ({ req, db }) => {
  const { societyId } = adminContext(db, req)
  const { page, size } = pageParams(req)
  const result = paginate(listVisitors(db, societyId, req.query, 'INVITATION'), page, size)
  return { ...result, content: result.content.map((v) => toVisitor(db, v, false)) }
})

route('GET', '/visitors/:id', ({ req, db }) => {
  const { societyId } = adminContext(db, req)
  const v = inScope(db.visitors.find((x) => x.id === req.params.id), societyId, ['VISITOR_NOT_FOUND', 'This visitor record no longer exists.'])
  return toVisitor(db, v)
})

// Admins cannot decide or move visitors (RESIDENT / GUARD only in the backend).
for (const action of ['approve', 'reject', 'entry', 'exit', 'cancel']) {
  route('POST', `/visitors/:id/${action}`, ({ req, db }) => {
    adminContext(db, req)
    throw fail.forbidden()
  })
}

function inDeliveryScope(d: DeliveryRow, scope: string | undefined) {
  switch (scope) {
    case 'PENDING':
      return d.approvalStatus === 'PENDING'
    case 'ACTIVE':
      return (d.approvalStatus === 'APPROVED' && d.movementStatus === 'NOT_ENTERED') || d.movementStatus === 'INSIDE'
    default:
      return true
  }
}

route('GET', '/deliveries', ({ req, db }) => {
  const { societyId } = adminContext(db, req)
  const { page, size } = pageParams(req)
  const from = req.query.from ? Date.parse(req.query.from) : null
  const rows = db.deliveries
    .filter((d) => d.societyId === societyId)
    .filter((d) => inDeliveryScope(d, req.query.scope))
    .filter((d) => !req.query.flatId || d.flatId === req.query.flatId)
    .filter((d) => from === null || Date.parse(d.requestedAt) >= from)
    .filter((d) => matchesQuery(req.query.q, d.company, d.agentName, flatRef(db, d.flatId).label))
    .sort((a, b) => b.requestedAt.localeCompare(a.requestedAt))
  const result = paginate(rows, page, size)
  return { ...result, content: result.content.map((d) => toDelivery(db, d, false)) }
})

route('GET', '/deliveries/:id', ({ req, db }) => {
  const { societyId } = adminContext(db, req)
  const d = inScope(db.deliveries.find((x) => x.id === req.params.id), societyId, ['DELIVERY_NOT_FOUND', 'This delivery record no longer exists.'])
  return toDelivery(db, d)
})
