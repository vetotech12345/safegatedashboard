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

// ---------------------------------------------------------------- roles and permissions (V13/V14)

export function roleOf(db: MockDb, code: string) {
  return db.roles.find((r) => r.code === code)
}

/** Permissions a role grants; an inactive role grants nothing (RolePermissionRegistry). */
export function rolePermissions(db: MockDb, code: string): string[] {
  const role = roleOf(db, code)
  return role && role.status === 'ACTIVE' ? role.permissions : []
}

/** Staff roles (type ADMIN: Society Admin, templates, custom roles) use the dashboard. */
export function isStaffRole(db: MockDb, code: string) {
  return roleOf(db, code)?.type === 'ADMIN'
}

/** AccessService.permissionsIn: the union of the user's active roles in the society (+ SUPER_ADMIN's everywhere). */
export function permissionsIn(db: MockDb, user: UserRow, societyId: string): Set<string> {
  const result = new Set<string>()
  if (user.superAdmin) rolePermissions(db, 'SUPER_ADMIN').forEach((p) => result.add(p))
  for (const m of activeMemberships(db, user.id)) {
    if (m.societyId === societyId) rolePermissions(db, m.role).forEach((p) => result.add(p))
  }
  return result
}

export function hasPermission(db: MockDb, user: UserRow, societyId: string, permission: string) {
  return permissionsIn(db, user, societyId).has(permission)
}

/** Platform permissions come from SUPER_ADMIN only. */
export function hasPlatformPermission(db: MockDb, user: UserRow, permission: string) {
  return user.superAdmin && rolePermissions(db, 'SUPER_ADMIN').includes(permission)
}

/** Users holding `permission` in the society (AccessService.userIdsWithPermission). */
export function userIdsWithPermission(db: MockDb, societyId: string, permission: string) {
  return [...new Set(db.memberships
    .filter((m) => m.societyId === societyId && m.status === 'ACTIVE' && rolePermissions(db, m.role).includes(permission))
    .map((m) => m.userId))]
}

/** SocietyAdminGuard: a society keeps at least one active Society Admin (with an active account). */
export function ensureAnotherAdmin(db: MockDb, societyId: string, userId: string) {
  const others = db.memberships.some((m) => m.societyId === societyId && m.role === 'SOCIETY_ADMIN' && m.status === 'ACTIVE'
    && m.userId !== userId && db.users.find((u) => u.id === m.userId)?.status === 'ACTIVE')
  if (!others) throw fail.conflict('LAST_SOCIETY_ADMIN', 'The society must keep at least one active Society Admin.')
}

/** User.displayName: the name once the profile is complete, else a masked mobile number. */
export function displayName(user: UserRow) {
  return user.profileComplete && user.name ? user.name : `User ${'*'.repeat(Math.max(0, user.mobile.length - 4))}${user.mobile.slice(-4)}`
}

/** Super admin, or someone with a staff role in the society. */
export function isSocietyAdmin(db: MockDb, user: UserRow, societyId: string) {
  if (user.superAdmin) return true
  return activeMemberships(db, user.id).some((m) => m.societyId === societyId && isStaffRole(db, m.role))
}

/**
 * 403 unless the caller may act in `societyId`: holds `permission` (or one of several) there, or (no permission
 * given) is a Society Admin there or a super admin.
 */
export function requireAdmin(db: MockDb, user: UserRow, societyId: string, permission?: string | readonly string[]) {
  const anyOf = typeof permission === 'string' ? [permission] : permission
  const allowed = anyOf
    ? anyOf.some((p) => hasPermission(db, user, societyId, p))
    : user.superAdmin || activeMemberships(db, user.id).some((m) => m.societyId === societyId && m.role === 'SOCIETY_ADMIN')
  if (allowed) return
  throw isMemberOf(db, user, societyId)
    ? fail.forbidden()
    : fail.forbidden('SOCIETY_ACCESS_DENIED', "You don't have access to this society.")
}

type Needs = string | readonly string[]

/**
 * The permission the backend services check for an admin endpoint ([path, read, write]; GET is a read; a list means
 * any of them). Mirrors the access.require(...) calls closely enough for the mock; the first matching rule wins and
 * other paths need a Society Admin.
 */
const ENDPOINT_PERMISSIONS: [RegExp, Needs, Needs][] = [
  [/^\/admin\/dashboard/, 'REPORT_VIEW', 'REPORT_VIEW'],
  [/^\/reports\//, 'REPORT_VIEW', 'REPORT_VIEW'],
  [/^\/audit-logs/, 'AUDIT_VIEW', 'AUDIT_VIEW'],
  [/^\/flats\/[^/]+\/occupancy-history/, 'RESIDENT_VIEW', 'RESIDENT_VIEW'],
  [/^\/(towers|flats|society\/flats)(\/|$)/, 'SOCIETY_VIEW', 'STRUCTURE_MANAGE'],
  [/^\/residents/, 'RESIDENT_VIEW', 'RESIDENT_EDIT'],
  [/^\/guards\/parking/, 'PARKING_LOG_VIEW', 'PARKING_LOG_VIEW'],
  [/^\/guards/, 'GUARD_VIEW', 'GUARD_EDIT'],
  [/^\/gates/, 'SOCIETY_VIEW', 'GATE_MANAGE'],
  [/^\/(visitors|visitor-invitations)/, 'VISITOR_LOG_VIEW', 'VISITOR_LOG_VIEW'],
  [/^\/deliveries/, 'DELIVERY_LOG_VIEW', 'DELIVERY_LOG_VIEW'],
  [/^\/domestic-staff/, 'STAFF_VIEW', 'STAFF_EDIT'],
  [/^\/complaints/, 'COMPLAINT_VIEW', 'COMPLAINT_EDIT'],
  // NoticeService.worksOnNotices: the admin list (drafts included) is for staff who work on notices.
  [/^\/notices/, ['NOTICE_CREATE', 'NOTICE_EDIT', 'NOTICE_PUBLISH', 'NOTICE_DELETE'], 'NOTICE_EDIT'],
  [/^\/societies\/[^/]+\/parking\/settings/, 'PARKING_VIEW', 'PARKING_SETTINGS_MANAGE'],
  [/^\/parking\/(areas|slots|availability)/, 'PARKING_VIEW', 'PARKING_INVENTORY_MANAGE'],
  [/^\/vehicles/, 'VEHICLE_VIEW', 'VEHICLE_EDIT'],
  // ParkingAllocationService / ParkingRequestService: admins read with either permission.
  [/^\/parking\/(allocations|permits|requests|visitor-requests)/, ['PARKING_ALLOCATION_MANAGE', 'PARKING_LOG_VIEW'], 'PARKING_ALLOCATION_MANAGE'],
  // ParkingGateService.cancel needs PARKING_LOG_VIEW and PARKING_ALLOCATION_MANAGE (roles with the latter hold both).
  [/^\/parking\/sessions/, 'PARKING_LOG_VIEW', 'PARKING_ALLOCATION_MANAGE'],
  [/^\/parking\/quotes/, 'PARKING_VIEW', 'PARKING_VIEW'],
  [/^\/parking\/rates/, 'PARKING_VIEW', 'PARKING_RATE_MANAGE'],
  [/^\/parking\/(payments|receipts)/, 'PARKING_LOG_VIEW', 'PARKING_PAYMENT_MANAGE'],
  [/^\/parking\/reports/, 'PARKING_REPORT_VIEW', 'PARKING_REPORT_VIEW'],
  [/^\/amenity-bookings/, 'AMENITY_VIEW', 'AMENITY_APPROVE'],
  [/^\/amenities/, 'AMENITY_VIEW', 'AMENITY_MANAGE'],
  [/^\/billing\//, 'BILL_VIEW', 'BILL_CREATE'],
  // Proposed codes (src/utils/permissions.ts PROPOSED_SOCIETY_PERMISSIONS).
  [/^\/emergency-alerts/, 'EMERGENCY_ALERT_VIEW', 'EMERGENCY_ALERT_MANAGE'],
  [/^\/(polls|events)/, 'COMMUNITY_VIEW', 'COMMUNITY_MODERATE'],
  [/^\/(gate-passes|kid-exit-passes)/, 'GATE_PASS_LOG_VIEW', 'GATE_PASS_LOG_VIEW'],
]

/**
 * Operations with a permission of their own (V15: one permission per operation), checked before
 * ENDPOINT_PERMISSIONS. Where the backend decides from the request (a gate on a new guard, publishing on create,
 * the author's own draft, the first photo), the handler checks the rest.
 */
const OPERATION_PERMISSIONS: [method: string, path: RegExp, needs: Needs][] = [
  ['POST', /^\/residents$/, 'RESIDENT_CREATE'],
  ['POST', /^\/residents\/[^/]+\/(approve|reject)$/, 'RESIDENT_APPROVE'],
  ['POST', /^\/residents\/[^/]+\/end$/, 'RESIDENT_DELETE'],
  ['POST', /^\/domestic-staff$/, 'STAFF_CREATE'],
  ['POST', /^\/domestic-staff\/[^/]+\/photo$/, ['STAFF_EDIT', 'STAFF_CREATE']],
  ['POST', /^\/guards$/, 'GUARD_CREATE'],
  ['POST', /^\/guards\/[^/]+\/assignments$/, 'GUARD_ASSIGN'],
  ['GET', /^\/complaints\/assignees$/, 'COMPLAINT_ASSIGN'],
  ['PUT', /^\/complaints\/[^/]+$/, ['COMPLAINT_EDIT', 'COMPLAINT_ASSIGN']],
  ['POST', /^\/notices$/, 'NOTICE_CREATE'],
  ['POST', /^\/notices\/[^/]+\/publish$/, 'NOTICE_PUBLISH'],
  ['DELETE', /^\/notices\/[^/]+$/, 'NOTICE_DELETE'],
  ['POST', /^\/notices\/[^/]+\/attachments$/, ['NOTICE_EDIT', 'NOTICE_CREATE']],
  ['POST', /^\/vehicles$/, 'VEHICLE_CREATE'],
  ['POST', /^\/vehicles\/[^/]+\/(approve|reject|suspend)$/, 'VEHICLE_APPROVE'],
  ['POST', /^\/parking\/payments\/(manual|[^/]+\/(confirm|fail))$/, 'PARKING_PAYMENT_RECORD'],
  ['POST', /^\/parking\/payments\/([^/]+\/refund|waivers)$/, 'PARKING_PAYMENT_MANAGE'],
  ['POST', /^\/billing\/bills\/[^/]+\/payments$/, 'BILL_PAYMENT_RECORD'],
  ['POST', /^\/billing\/runs\/preview$/, 'BILL_VIEW'],
]

export function endpointPermission(req: MockRequest): Needs | undefined {
  const method = req.method.toUpperCase()
  const operation = OPERATION_PERMISSIONS.find(([m, pattern]) => m === method && pattern.test(req.path))
  if (operation) return operation[2]
  const rule = ENDPOINT_PERMISSIONS.find(([pattern]) => pattern.test(req.path))
  if (!rule) return undefined
  return req.method.toUpperCase() === 'GET' ? rule[1] : rule[2]
}

/**
 * Admin endpoint entry: authenticate + route gate (super admin or a staff role, like
 * hasAnyRole('SUPER_ADMIN','SOCIETY_STAFF')) + society context + the endpoint's permission.
 */
export function adminContext(db: MockDb, req: MockRequest, explicitSocietyId?: string | null) {
  const user = authenticate(db, req)
  if (!user.superAdmin && !activeMemberships(db, user.id).some((m) => isStaffRole(db, m.role))) throw fail.forbidden()
  const societyId = resolveSocietyId(db, user, req, explicitSocietyId ?? req.query.societyId)
  requireAdmin(db, user, societyId, endpointPermission(req))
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
  // UserMeService.rank: RESIDENT > GUARD > SOCIETY_ADMIN > any other staff role (unchanged for the mobile app).
  const rank = (code: Role) => (ROLE_PRECEDENCE.indexOf(code) === -1 ? ROLE_PRECEDENCE.length : ROLE_PRECEDENCE.indexOf(code))
  const role =
    visible
      .filter((m) => m.societyId === context)
      .map((m) => m.role)
      .sort((a, b) => rank(a) - rank(b))[0] ?? (user.superAdmin ? 'SUPER_ADMIN' : null)
  const societyPermissions: Record<string, string[]> = {}
  for (const m of visible) {
    const set = new Set(societyPermissions[m.societyId] ?? [])
    rolePermissions(db, m.role).forEach((p) => set.add(p))
    societyPermissions[m.societyId] = [...set]
  }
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
    memberships: visible.map((m) => ({
      societyId: m.societyId,
      societyName: db.societies.find((s) => s.id === m.societyId)!.name,
      role: m.role,
      roleName: roleOf(db, m.role)?.name ?? m.role,
      roleType: roleOf(db, m.role)?.type ?? null,
      status: m.status,
    })),
    platformPermissions: user.superAdmin ? rolePermissions(db, 'SUPER_ADMIN') : [],
    societyPermissions,
  }
}
