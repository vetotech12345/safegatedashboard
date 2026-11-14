// DEVELOPMENT ONLY. Authentication, society scoping and DTO mapping for the mock API.
// Mirrors com.mygateapp.security.AccessService so the dashboard sees the same errors it would
// get from the real backend (403 SOCIETY_ACCESS_DENIED, 404 for other societies' records, …).

import type { CurrentUser, Role } from '@/features/auth/types'
import type { Complaint } from '@/features/complaints/types'
import type { Delivery } from '@/features/deliveries/types'
import type { Attendance, Staff } from '@/features/domestic-help/types'
import type { Flat } from '@/features/flats/types'
import type { Guard } from '@/features/guards/types'
import type { Notice } from '@/features/notices/types'
import type { Resident } from '@/features/residents/types'
import type { Tower } from '@/features/towers/types'
import type { Visitor, VisitorDisplayStatus } from '@/features/visitors/types'
import type { FlatRef, GateRef } from '@/types/api'
import type { DeliveryRow, MockDb, ResidencyRow, UserRow, VisitorRow } from './db'
import { fail, type MockRequest } from './http'
import { newId } from './prng'

export const ROLE_PRECEDENCE: Role[] = ['RESIDENT', 'GUARD', 'SOCIETY_ADMIN']

// ---------------------------------------------------------------- identity

export function authenticate(db: MockDb, req: MockRequest): UserRow {
  const header = req.headers['authorization'] ?? ''
  const token = header.startsWith('Bearer ') ? header.slice(7) : null
  if (!token) throw fail.unauthorized()
  const session = db.sessions.find((s) => s.accessToken === token)
  if (!session || session.revoked) throw fail.unauthorized('INVALID_TOKEN', 'Your session has expired. Please log in again.')
  if (Date.now() > session.accessExpiresAt) throw fail.unauthorized('INVALID_TOKEN', 'Your session has expired. Please log in again.')
  const user = db.users.find((u) => u.id === session.userId)
  if (!user || user.status !== 'ACTIVE') throw fail.unauthorized('SESSION_REVOKED', 'Your session has ended. Please log in again.')
  return user
}

/** Active memberships in active societies (same filter as AccessService.load). */
export function activeMemberships(db: MockDb, userId: string) {
  return db.memberships
    .filter((m) => m.userId === userId && m.status === 'ACTIVE')
    .filter((m) => db.societies.find((s) => s.id === m.societyId)?.status === 'ACTIVE')
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
}

function isMemberOf(db: MockDb, user: UserRow, societyId: string) {
  return activeMemberships(db, user.id).some((m) => m.societyId === societyId)
}

/** X-Society-Id, else the user's first society. Super admins without a header get 400 SOCIETY_CONTEXT_REQUIRED. */
export function currentSocietyId(db: MockDb, user: UserRow, req: MockRequest): string {
  const header = req.headers['x-society-id']?.trim()
  if (header) {
    if (!/^[0-9a-f-]{36}$/i.test(header)) throw fail.field('INVALID_REQUEST', 'X-Society-Id', 'X-Society-Id must be a UUID')
    if (user.superAdmin || isMemberOf(db, user, header)) return header
    throw fail.forbidden('SOCIETY_ACCESS_DENIED', "You don't have access to this society.")
  }
  const first = activeMemberships(db, user.id)[0]
  if (first) return first.societyId
  if (user.superAdmin) throw fail.badRequest('SOCIETY_CONTEXT_REQUIRED', 'Select a society (X-Society-Id header or societyId parameter).')
  throw fail.forbidden('NO_ACTIVE_MEMBERSHIP', 'Your account is not linked to an active society yet. Please contact your society office.')
}

/** Explicit `societyId` (admin APIs) checked against the caller, or the current society. */
export function resolveSocietyId(db: MockDb, user: UserRow, req: MockRequest, explicit?: string | null): string {
  if (!explicit) return currentSocietyId(db, user, req)
  if (user.superAdmin || isMemberOf(db, user, explicit)) return explicit
  throw fail.forbidden('SOCIETY_ACCESS_DENIED', "You don't have access to this society.")
}

export function isSocietyAdmin(db: MockDb, user: UserRow, societyId: string) {
  if (user.superAdmin) return true
  return activeMemberships(db, user.id).some((m) => m.societyId === societyId && m.role === 'SOCIETY_ADMIN')
}

/** 403 unless the caller administers `societyId` (SOCIETY_ADMIN there, or SUPER_ADMIN). */
export function requireAdmin(db: MockDb, user: UserRow, societyId: string) {
  if (isSocietyAdmin(db, user, societyId)) return
  throw isMemberOf(db, user, societyId)
    ? fail.forbidden()
    : fail.forbidden('SOCIETY_ACCESS_DENIED', "You don't have access to this society.")
}

/** Admin endpoint entry: authenticate + society context + admin rights. */
export function adminContext(db: MockDb, req: MockRequest, explicitSocietyId?: string | null) {
  const user = authenticate(db, req)
  const roles = new Set(activeMemberships(db, user.id).map((m) => m.role))
  if (!user.superAdmin && !roles.has('SOCIETY_ADMIN')) throw fail.forbidden()
  const societyId = resolveSocietyId(db, user, req, explicitSocietyId ?? req.query.societyId)
  requireAdmin(db, user, societyId)
  return { user, societyId }
}

export function requireSuperAdmin(db: MockDb, req: MockRequest) {
  const user = authenticate(db, req)
  if (!user.superAdmin) throw fail.forbidden()
  return user
}

/** Object-level tenant check: other societies' records are reported as not found. */
export function inScope<T extends { societyId: string }>(row: T | undefined, societyId: string, notFound: [string, string]): T {
  if (!row || row.societyId !== societyId) throw fail.notFound(notFound[0], notFound[1])
  return row
}

// ---------------------------------------------------------------- audit & notifications

export function audit(db: MockDb, societyId: string | null, actor: UserRow, action: string, entityType: string, entityId: string | null, summary: string) {
  db.audit.unshift({
    id: newId(),
    societyId,
    actorUserId: actor.id,
    actorName: actor.name,
    action,
    entityType,
    entityId,
    summary,
    details: null,
    ipAddress: '127.0.0.1',
    occurredAt: new Date().toISOString(),
  })
}

export function notify(db: MockDb, userIds: string[], type: string, title: string, body: string, referenceType: MockDb['notifications'][number]['referenceType'], referenceId: string | null) {
  const createdAt = new Date().toISOString()
  for (const userId of new Set(userIds)) {
    db.notifications.unshift({ id: newId(), userId, type, title, body, createdAt, read: false, referenceId, referenceType })
  }
}

export function societyAdminIds(db: MockDb, societyId: string) {
  return db.memberships.filter((m) => m.societyId === societyId && m.role === 'SOCIETY_ADMIN' && m.status === 'ACTIVE').map((m) => m.userId)
}

export function flatResidentIds(db: MockDb, flatIds: string[]) {
  return db.residencies.filter((r) => flatIds.includes(r.flatId) && r.status === 'ACTIVE').map((r) => r.userId)
}

// ---------------------------------------------------------------- refs & mappers

export function flatRef(db: MockDb, flatId: string): FlatRef {
  const f = db.flats.find((x) => x.id === flatId)!
  const tower = db.towers.find((t) => t.id === f.towerId)!
  const wing = f.wingId ? db.wings.find((w) => w.id === f.wingId)?.name ?? null : null
  const label = wing ? `${tower.code}-${wing}-${f.flatNumber}` : `${tower.code}-${f.flatNumber}`
  return { id: f.id, tower: tower.code, wing, number: f.flatNumber, label }
}

export function gateRef(db: MockDb, gateId: string | null): GateRef | null {
  if (!gateId) return null
  const g = db.gates.find((x) => x.id === gateId)
  return g ? { id: g.id, name: g.name } : null
}

export function userName(db: MockDb, userId: string | null): string | null {
  if (!userId) return null
  return db.users.find((u) => u.id === userId)?.name ?? null
}

export function visitorStatus(v: VisitorRow): VisitorDisplayStatus {
  if (v.movementStatus === 'INSIDE') return 'CHECKED_IN'
  if (v.movementStatus === 'EXITED') return 'CHECKED_OUT'
  if (v.approvalStatus === 'APPROVED' && v.source === 'INVITATION') return 'PRE_APPROVED'
  return v.approvalStatus
}

export function toVisitor(db: MockDb, v: VisitorRow, withHistory = true): Visitor {
  const { societyId: _s, flatId, gateId, createdByGuardId: _g, ...rest } = v
  return { ...rest, flat: flatRef(db, flatId), gate: gateRef(db, gateId), status: visitorStatus(v), photoUrl: null, history: withHistory ? v.history : [] }
}

export function deliveryStatus(d: DeliveryRow): Delivery['status'] {
  if (d.movementStatus === 'INSIDE') return 'ENTERED'
  if (d.movementStatus === 'EXITED') return 'COMPLETED'
  return d.approvalStatus
}

export function toDelivery(db: MockDb, d: DeliveryRow, withHistory = true): Delivery {
  const { societyId: _s, flatId, gateId, createdByGuardId: _g, ...rest } = d
  return { ...rest, flat: flatRef(db, flatId), gate: gateRef(db, gateId), status: deliveryStatus(d), history: withHistory ? d.history : [] }
}

export function toResident(db: MockDb, r: ResidencyRow): Resident {
  const user = db.users.find((u) => u.id === r.userId)!
  return {
    id: r.id,
    userId: r.userId,
    name: user.name ?? '',
    mobile: user.mobile,
    email: user.email,
    flat: flatRef(db, r.flatId),
    occupancy: r.occupancy,
    status: r.status,
    primary: r.primary,
    startDate: r.startDate,
    endDate: r.endDate,
    endReason: r.endReason,
    approvedAt: r.approvedAt,
    createdAt: r.createdAt,
    familyMembers: db.family
      .filter((f) => f.userId === r.userId && f.flatId === r.flatId)
      .map((f) => ({ id: f.id, flatId: f.flatId, name: f.name, relation: f.relation, mobile: f.mobile })),
  }
}

export function toTower(db: MockDb, towerId: string): Tower {
  const t = db.towers.find((x) => x.id === towerId)!
  return { ...t, wings: db.wings.filter((w) => w.towerId === t.id).map((w) => ({ ...w })) }
}

/**
 * Same as FlatService.java: only the detail endpoint returns occupants; create returns [], and
 * list / update / status responses send null.
 */
export function toFlat(db: MockDb, flatId: string, occupantsMode: 'detail' | 'created' | 'none' = 'none'): Flat {
  const f = db.flats.find((x) => x.id === flatId)!
  const tower = db.towers.find((t) => t.id === f.towerId)!
  const wing = f.wingId ? db.wings.find((w) => w.id === f.wingId) : undefined
  const occupants = db.residencies
    .filter((r) => r.flatId === f.id && (r.status === 'ACTIVE' || r.status === 'PENDING'))
    .map((r) => ({ membershipId: r.id, userId: r.userId, name: userName(db, r.userId) ?? '', occupancy: r.occupancy, status: r.status, primary: r.primary }))
  return {
    id: f.id,
    societyId: f.societyId,
    towerId: f.towerId,
    towerCode: tower.code,
    towerName: tower.name,
    wingId: f.wingId,
    wingName: wing?.name ?? null,
    floorNumber: f.floorNumber,
    flatNumber: f.flatNumber,
    label: flatRef(db, f.id).label,
    flatType: f.flatType,
    areaSqft: f.areaSqft,
    status: f.status,
    occupants: occupantsMode === 'detail' ? occupants : occupantsMode === 'created' ? [] : null,
    createdAt: f.createdAt,
  }
}

export function toGuard(db: MockDb, guardId: string): Guard {
  const g = db.guards.find((x) => x.id === guardId)!
  const user = db.users.find((u) => u.id === g.userId)!
  const a = db.assignments.find((x) => x.guardId === g.id && x.active)
  return {
    ...g,
    name: user.name ?? '',
    mobile: user.mobile,
    assignment: a ? toAssignment(db, a.id) : null,
  }
}

export function toAssignment(db: MockDb, assignmentId: string) {
  const a = db.assignments.find((x) => x.id === assignmentId)!
  const label = a.shiftName ? `${a.shiftName}${a.shiftStart && a.shiftEnd ? ` · ${a.shiftStart} – ${a.shiftEnd}` : ''}` : a.shiftStart && a.shiftEnd ? `${a.shiftStart} – ${a.shiftEnd}` : null
  const { guardId: _g, gateId, ...rest } = a
  return { ...rest, gate: gateRef(db, gateId)!, shiftLabel: label }
}

export function toStaff(db: MockDb, staffId: string): Staff {
  const s = db.staff.find((x) => x.id === staffId)!
  const records = db.attendance.filter((r) => r.staffId === s.id).sort((a, b) => b.checkInAt.localeCompare(a.checkInAt))
  const lastIn = records[0]
  const lastOut = records.find((r) => r.checkOutAt)
  const { societyId: _s, flatIds, createdAt: _c, ...rest } = s
  return {
    ...rest,
    assignedFlats: flatIds.filter((id) => db.flats.some((f) => f.id === id)).map((id) => flatRef(db, id)),
    inside: !!lastIn && !lastIn.checkOutAt,
    lastCheckInAt: lastIn?.checkInAt ?? null,
    lastCheckOutAt: lastOut?.checkOutAt ?? null,
  }
}

export function toAttendance(db: MockDb, id: string): Attendance {
  const r = db.attendance.find((x) => x.id === id)!
  const s = db.staff.find((x) => x.id === r.staffId)!
  return {
    id: r.id,
    staffId: r.staffId,
    staffName: s.name,
    category: s.category,
    checkInAt: r.checkInAt,
    checkOutAt: r.checkOutAt,
    gate: gateRef(db, r.gateId),
    recordedBy: r.recordedBy,
    checkOutRecordedBy: r.checkOutRecordedBy,
  }
}

export function toComplaint(db: MockDb, id: string, includeInternal = true): Complaint {
  const c = db.complaints.find((x) => x.id === id)!
  const { societyId: _s, flatId, raisedByUserId, assignedToUserId, comments, ...rest } = c
  return {
    ...rest,
    flat: flatRef(db, flatId),
    raisedBy: { id: raisedByUserId, name: userName(db, raisedByUserId) ?? 'Resident' },
    assignedTo: assignedToUserId ? { id: assignedToUserId, name: userName(db, assignedToUserId) ?? '' } : null,
    comments: comments.filter((x) => includeInternal || !x.internal),
  }
}

const AUDIENCE_LABEL: Record<string, string> = { ALL: 'Residents and guards', RESIDENTS: 'All residents', GUARDS: 'Security guards', TOWERS: 'Selected towers' }

export function toNotice(db: MockDb, id: string, viewerId: string): Notice {
  const n = db.notices.find((x) => x.id === id)!
  const towers = n.audienceType === 'TOWERS' ? db.towers.filter((t) => n.towerIds.includes(t.id)).map((t) => t.name) : []
  const { societyId: _s, deleted: _d, ...rest } = n
  return {
    ...rest,
    read: db.noticeReads.some((r) => r.noticeId === n.id && r.userId === viewerId),
    audience: towers.length ? towers.join(', ') : AUDIENCE_LABEL[n.audienceType],
  }
}

export function toUserMe(db: MockDb, user: UserRow, req?: MockRequest): CurrentUser {
  const visible = activeMemberships(db, user.id)
  const header = req?.headers['x-society-id']?.trim()
  const context = (header && visible.find((m) => m.societyId === header)?.societyId) ?? visible[0]?.societyId ?? null
  const role =
    visible
      .filter((m) => m.societyId === context)
      .map((m) => m.role)
      .sort((a, b) => ROLE_PRECEDENCE.indexOf(a) - ROLE_PRECEDENCE.indexOf(b))[0] ?? (user.superAdmin ? 'SUPER_ADMIN' : null)
  const roles: Role[] = []
  if (user.superAdmin) roles.push('SUPER_ADMIN')
  for (const m of visible) if (!roles.includes(m.role)) roles.push(m.role)
  const society = (id: string) => {
    const s = db.societies.find((x) => x.id === id)!
    return { id: s.id, name: s.name, city: s.city }
  }
  const residencies = db.residencies.filter((r) => r.userId === user.id && r.status === 'ACTIVE' && r.societyId === context)
  const guard = db.guards.find((g) => g.userId === user.id && g.societyId === context && g.status === 'ACTIVE')
  const assignment = guard ? db.assignments.find((a) => a.guardId === guard.id && a.active) : undefined
  return {
    id: user.id,
    name: user.name,
    mobile: user.mobile,
    countryCode: user.countryCode,
    email: user.email,
    role,
    roles,
    status: user.status,
    profileComplete: user.profileComplete,
    avatarUrl: null,
    activeSocietyId: context,
    resident:
      role === 'RESIDENT' && residencies.length
        ? {
            society: society(context!),
            flats: residencies.map((r) => flatRef(db, r.flatId)),
            primaryFlatId: (residencies.find((r) => r.primary) ?? residencies[0]).flatId,
            occupancy: residencies[0].occupancy,
            familyMembers: db.family.filter((f) => f.userId === user.id).map((f) => ({ id: f.id, name: f.name, relation: f.relation, mobile: f.mobile })),
          }
        : null,
    guard:
      role === 'GUARD' && guard
        ? {
            id: guard.id,
            society: society(context!),
            gate: assignment ? gateRef(db, assignment.gateId) : null,
            shift: assignment ? toAssignment(db, assignment.id).shiftLabel : null,
            onDuty: guard.onDuty,
            permissions: guard.permissions,
          }
        : null,
    memberships: visible.map((m) => ({ societyId: m.societyId, societyName: db.societies.find((s) => s.id === m.societyId)!.name, role: m.role, status: m.status })),
  }
}
