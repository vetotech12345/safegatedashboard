// DEVELOPMENT ONLY. Mock of reports/controller/DashboardController.java (admin parts) and audit/controller/AuditController.java.

import { toLocalDateString } from '@/utils/format'
import { activeMemberships, adminContext, authenticate, deliveryStatus, isStaffRole, resolveSocietyId, requireAdmin, visitorStatus } from '../context'
import type { MockDb } from '../db'
import { fail, paginate, pageParams, route } from '../http'

function localDate(isoInstant: string) {
  return toLocalDateString(new Date(isoInstant))
}

/** Inclusive local-date range; default last 7 days (backend default). Max 366 days. */
function range(query: Record<string, string>) {
  const today = new Date()
  const to = query.to || toLocalDateString(today)
  const fromDefault = new Date(today)
  fromDefault.setDate(fromDefault.getDate() - 6)
  const from = query.from || toLocalDateString(fromDefault)
  if (from > to) throw fail.field('VALIDATION_FAILED', 'from', '"from" must not be after "to"')
  const days: string[] = []
  const d = new Date(`${from}T00:00:00`)
  const end = new Date(`${to}T00:00:00`)
  while (d <= end && days.length < 366) {
    days.push(toLocalDateString(d))
    d.setDate(d.getDate() + 1)
  }
  return { from, to, days }
}

function countBy<T>(items: T[], key: (t: T) => string) {
  const out: Record<string, number> = {}
  for (const i of items) out[key(i)] = (out[key(i)] ?? 0) + 1
  return out
}

function daily<T>(days: string[], items: T[], date: (t: T) => string, breakdown: (t: T) => string) {
  return days.map((day) => {
    const list = items.filter((i) => date(i) === day)
    return { date: day, total: list.length, breakdown: countBy(list, breakdown) }
  })
}

function reportContext(db: MockDb, req: Parameters<Parameters<typeof route>[2]>[0]['req']) {
  return adminContext(db, req, req.query.societyId)
}

route('GET', '/admin/dashboard', ({ req, db }) => {
  const { societyId } = reportContext(db, req)
  const today = toLocalDateString(new Date())
  const visitors = db.visitors.filter((v) => v.societyId === societyId)
  const deliveries = db.deliveries.filter((d) => d.societyId === societyId)
  const flats = db.flats.filter((f) => f.societyId === societyId && f.status === 'ACTIVE')
  const activeResidencies = db.residencies.filter((r) => r.societyId === societyId && r.status === 'ACTIVE')
  const occupied = new Set(activeResidencies.map((r) => r.flatId))
  const guards = db.guards.filter((g) => g.societyId === societyId && g.status === 'ACTIVE')
  const complaints = db.complaints.filter((c) => c.societyId === societyId)
  return {
    societyId,
    date: today,
    visitorsToday: visitors.filter((v) => v.source === 'WALK_IN' ? localDate(v.requestedAt) === today : v.entryAt && localDate(v.entryAt) === today).length,
    pendingVisitorApprovals: visitors.filter((v) => v.approvalStatus === 'PENDING').length,
    visitorsInside: visitors.filter((v) => v.movementStatus === 'INSIDE').length,
    deliveriesToday: deliveries.filter((d) => localDate(d.requestedAt) === today).length,
    pendingDeliveryApprovals: deliveries.filter((d) => d.approvalStatus === 'PENDING').length,
    openComplaints: complaints.filter((c) => c.status === 'OPEN').length,
    inProgressComplaints: complaints.filter((c) => c.status === 'IN_PROGRESS').length,
    pendingResidentRequests: db.residencies.filter((r) => r.societyId === societyId && r.status === 'PENDING').length,
    activeResidents: new Set(activeResidencies.map((r) => r.userId)).size,
    activeGuards: guards.length,
    guardsOnDuty: guards.filter((g) => g.onDuty).length,
    staffInside: db.attendance.filter((a) => a.societyId === societyId && !a.checkOutAt).length,
    totalFlats: flats.length,
    occupiedFlats: flats.filter((f) => occupied.has(f.id)).length,
    generatedAt: new Date().toISOString(),
  }
})

route('GET', '/reports/visitors', ({ req, db }) => {
  const { societyId } = reportContext(db, req)
  const { from, to, days } = range(req.query)
  const rows = db.visitors.filter((v) => v.societyId === societyId && localDate(v.requestedAt) >= from && localDate(v.requestedAt) <= to)
  return {
    from,
    to,
    total: rows.length,
    entered: rows.filter((v) => v.entryAt).length,
    rejected: rows.filter((v) => v.approvalStatus === 'REJECTED').length,
    invited: rows.filter((v) => v.source === 'INVITATION').length,
    byStatus: countBy(rows, (v) => visitorStatus(v)),
    byType: countBy(rows, (v) => v.type),
    daily: daily(days, rows, (v) => localDate(v.requestedAt), (v) => visitorStatus(v)),
  }
})

route('GET', '/reports/deliveries', ({ req, db }) => {
  const { societyId } = reportContext(db, req)
  const { from, to, days } = range(req.query)
  const rows = db.deliveries.filter((d) => d.societyId === societyId && localDate(d.requestedAt) >= from && localDate(d.requestedAt) <= to)
  return {
    from,
    to,
    total: rows.length,
    entered: rows.filter((d) => d.entryAt).length,
    rejected: rows.filter((d) => d.approvalStatus === 'REJECTED').length,
    leftAtGate: rows.filter((d) => d.approvalStatus === 'LEFT_AT_GATE').length,
    byCategory: countBy(rows, (d) => d.category),
    byStatus: countBy(rows, (d) => deliveryStatus(d)),
    daily: daily(days, rows, (d) => localDate(d.requestedAt), (d) => d.category),
  }
})

route('GET', '/reports/complaints', ({ req, db }) => {
  const { societyId } = reportContext(db, req)
  const { from, to, days } = range(req.query)
  const all = db.complaints.filter((c) => c.societyId === societyId)
  const raised = all.filter((c) => localDate(c.createdAt) >= from && localDate(c.createdAt) <= to)
  const resolved = all.filter((c) => c.resolvedAt && localDate(c.resolvedAt) >= from && localDate(c.resolvedAt) <= to)
  const hours = resolved.map((c) => (Date.parse(c.resolvedAt!) - Date.parse(c.createdAt)) / 3_600_000)
  return {
    from,
    to,
    raised: raised.length,
    resolved: resolved.length,
    averageResolutionHours: hours.length ? Math.round((hours.reduce((a, b) => a + b, 0) / hours.length) * 10) / 10 : null,
    currentlyOpen: all.filter((c) => c.status === 'OPEN' || c.status === 'IN_PROGRESS').length,
    byStatus: countBy(raised, (c) => c.status),
    byCategory: countBy(raised, (c) => c.category),
    daily: daily(days, raised, (c) => localDate(c.createdAt), (c) => c.status),
  }
})

route('GET', '/audit-logs', ({ req, db }) => {
  const user = authenticate(db, req)
  const isAdmin = user.superAdmin || activeMemberships(db, user.id).some((m) => isStaffRole(db, m.role))
  if (!isAdmin) throw fail.forbidden()
  // Super admins may omit both societyId and X-Society-Id to search every society.
  const platformWide = user.superAdmin && !req.query.societyId && !req.headers['x-society-id']
  let societyId: string | null = null
  if (!platformWide) {
    societyId = resolveSocietyId(db, user, req, req.query.societyId)
    requireAdmin(db, user, societyId, 'AUDIT_VIEW')
  }
  const { page, size } = pageParams(req)
  const rows = db.audit
    .filter((a) => platformWide || a.societyId === societyId)
    .filter((a) => !req.query.action || a.action === req.query.action)
    .filter((a) => !req.query.entityType || a.entityType === req.query.entityType)
    .filter((a) => !req.query.entityId || a.entityId === req.query.entityId)
    .filter((a) => !req.query.actorId || a.actorUserId === req.query.actorId)
    .filter((a) => !req.query.from || localDate(a.occurredAt) >= req.query.from)
    .filter((a) => !req.query.to || localDate(a.occurredAt) <= req.query.to)
    .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))
  return paginate(rows, page, size)
})
