import type { CurrentUser, Membership } from '@/features/auth/types'
import { humanize } from '@/utils/format'

/**
 * Permission codes from com.mygateapp.security.Permission that the dashboard refers to.
 *
 * What a user may do is NOT decided here: GET /users/me returns the user's permissions
 * (`platformPermissions`, `societyPermissions`), computed by the backend from their roles — including
 * roles a society created itself. The dashboard uses them only to hide navigation and buttons;
 * the backend checks every request.
 */
export const PLATFORM_PERMISSIONS = [
  'PLATFORM_SOCIETY_CREATE',
  'PLATFORM_SOCIETY_STATUS',
  'PLATFORM_ADMIN_MANAGE',
  'PLATFORM_USER_STATUS',
  'PLATFORM_ROLE_MANAGE',
  'PLATFORM_STATS_VIEW',
  'PLATFORM_SETTINGS_MANAGE',
] as const

/**
 * Permissions that staff roles can hold in a society (scope SOCIETY in the backend catalogue, in catalogue order).
 * Since V15 every operation has its own code (RESIDENT_CREATE, BILL_WAIVE, ...); the coarse *_MANAGE codes of V13
 * that covered several operations are gone, except where a module has one setup operation (STRUCTURE_MANAGE,
 * AMENITY_MANAGE, ...).
 */
export const SOCIETY_PERMISSIONS = [
  'SOCIETY_VIEW',
  'SOCIETY_UPDATE',
  'STRUCTURE_MANAGE',
  'PARKING_VIEW',
  'PARKING_INVENTORY_MANAGE',
  'PARKING_ALLOCATION_MANAGE',
  'PARKING_SETTINGS_MANAGE',
  'ROLE_VIEW',
  'ROLE_ASSIGN',
  'ROLE_MANAGE',
  'RESIDENT_VIEW',
  'RESIDENT_CREATE',
  'RESIDENT_EDIT',
  'RESIDENT_DELETE',
  'RESIDENT_APPROVE',
  'STAFF_VIEW',
  'STAFF_CREATE',
  'STAFF_EDIT',
  'VISITOR_LOG_VIEW',
  'DELIVERY_LOG_VIEW',
  'PARKING_LOG_VIEW',
  'VEHICLE_VIEW',
  'VEHICLE_CREATE',
  'VEHICLE_EDIT',
  'VEHICLE_APPROVE',
  'GATE_MANAGE',
  'GUARD_VIEW',
  'GUARD_CREATE',
  'GUARD_EDIT',
  'GUARD_ASSIGN',
  'BILL_VIEW',
  'BILL_CREATE',
  'BILL_PAYMENT_RECORD',
  'BILL_WAIVE',
  'PARKING_PAYMENT_RECORD',
  'PARKING_PAYMENT_MANAGE',
  'PARKING_RATE_MANAGE',
  'COMPLAINT_VIEW',
  'COMPLAINT_EDIT',
  'COMPLAINT_ASSIGN',
  'AMENITY_VIEW',
  'AMENITY_APPROVE',
  'AMENITY_MANAGE',
  'NOTICE_READ',
  'NOTICE_CREATE',
  'NOTICE_EDIT',
  'NOTICE_DELETE',
  'NOTICE_PUBLISH',
  'REPORT_VIEW',
  'REPORT_EXPORT',
  'PARKING_REPORT_VIEW',
  'AUDIT_VIEW',
] as const

/**
 * PROPOSED codes for mock-first admin pages the backend has no staff permission for yet. They are NOT in V13–V15:
 * rename them to the backend's codes when its migration lands. Until then a real backend never sends them, so these
 * pages stay hidden there; the mock catalogue grants them to Society Admin and Super Admin.
 */
export const PROPOSED_SOCIETY_PERMISSIONS = [
  // SOS / emergency alerts (docs/audit-dashboard.md §3, C5)
  'EMERGENCY_ALERT_VIEW',
  'EMERGENCY_ALERT_MANAGE',
  // Polls & events moderation (MISSING_BACKEND_APIS #15)
  'COMMUNITY_VIEW',
  'COMMUNITY_MODERATE',
  // Gate pass & kid exit pass log, read-only (MISSING_BACKEND_APIS #16)
  'GATE_PASS_LOG_VIEW',
] as const

export type PlatformPermission = (typeof PLATFORM_PERMISSIONS)[number]
export type SocietyPermission = (typeof SOCIETY_PERMISSIONS)[number] | (typeof PROPOSED_SOCIETY_PERMISSIONS)[number]
export type Permission = PlatformPermission | SocietyPermission

/** Staff who draft, edit, publish or delete notices work on notices: they see the notices page, drafts included. */
export const NOTICE_WORK: readonly SocietyPermission[] = ['NOTICE_CREATE', 'NOTICE_EDIT', 'NOTICE_PUBLISH', 'NOTICE_DELETE']
/** Staff who record parking payments, or refund and waive them. */
export const PARKING_MONEY: readonly SocietyPermission[] = ['PARKING_PAYMENT_RECORD', 'PARKING_PAYMENT_MANAGE']

/**
 * Backends older than V13 do not send permissions in /users/me. For them the dashboard falls back to
 * what a Society Admin and a super admin could do before roles became configurable (V8 + V9), in today's codes.
 */
const LEGACY_SOCIETY_ADMIN: readonly SocietyPermission[] = [
  'SOCIETY_VIEW', 'SOCIETY_UPDATE', 'STRUCTURE_MANAGE', 'PARKING_VIEW', 'PARKING_INVENTORY_MANAGE', 'PARKING_ALLOCATION_MANAGE',
  'PARKING_SETTINGS_MANAGE', 'RESIDENT_VIEW', 'RESIDENT_CREATE', 'RESIDENT_EDIT', 'RESIDENT_DELETE', 'RESIDENT_APPROVE',
  'STAFF_VIEW', 'STAFF_CREATE', 'STAFF_EDIT', 'VISITOR_LOG_VIEW', 'DELIVERY_LOG_VIEW', 'PARKING_LOG_VIEW', 'VEHICLE_VIEW',
  'VEHICLE_CREATE', 'VEHICLE_EDIT', 'VEHICLE_APPROVE', 'GATE_MANAGE', 'GUARD_VIEW', 'GUARD_CREATE', 'GUARD_EDIT',
  'GUARD_ASSIGN', 'PARKING_PAYMENT_RECORD', 'PARKING_PAYMENT_MANAGE', 'PARKING_RATE_MANAGE', 'COMPLAINT_VIEW',
  'COMPLAINT_EDIT', 'COMPLAINT_ASSIGN', 'NOTICE_READ', 'NOTICE_CREATE', 'NOTICE_EDIT', 'NOTICE_DELETE', 'NOTICE_PUBLISH',
  'REPORT_VIEW', 'REPORT_EXPORT', 'PARKING_REPORT_VIEW', 'AUDIT_VIEW',
]
const LEGACY_PLATFORM: readonly PlatformPermission[] = [
  'PLATFORM_SOCIETY_CREATE', 'PLATFORM_SOCIETY_STATUS', 'PLATFORM_ADMIN_MANAGE', 'PLATFORM_STATS_VIEW',
  'PLATFORM_SETTINGS_MANAGE', 'PLATFORM_USER_STATUS',
]

export function isSuperAdmin(user: CurrentUser | null | undefined): boolean {
  return !!user?.roles?.includes('SUPER_ADMIN')
}

/** Staff roles (Society Admin, templates such as Treasurer, custom roles) use the dashboard; residents and guards use the app. */
function isStaffMembership(m: Membership): boolean {
  return m.status === 'ACTIVE' && (m.roleType ? m.roleType === 'ADMIN' : m.role === 'SOCIETY_ADMIN')
}

/** Societies where the user holds an active staff role, one entry per society (first role wins). */
export function adminMemberships(user: CurrentUser | null | undefined): Membership[] {
  const seen = new Set<string>()
  const result: Membership[] = []
  for (const m of user?.memberships ?? []) {
    if (!isStaffMembership(m) || seen.has(m.societyId)) continue
    seen.add(m.societyId)
    result.push(m)
  }
  return result
}

/** The user's active staff roles in one society. */
export function staffRolesIn(user: CurrentUser | null | undefined, societyId: string | null): Membership[] {
  if (!societyId) return []
  return (user?.memberships ?? []).filter((m) => m.societyId === societyId && isStaffMembership(m))
}

/** Only super admins and people holding a staff role may use the dashboard. */
export function canUseDashboard(user: CurrentUser | null | undefined): boolean {
  if (!user || user.status !== 'ACTIVE') return false
  return isSuperAdmin(user) || adminMemberships(user).length > 0
}

/**
 * Permissions the user has in `societyId`. Without a society only platform permissions count
 * (a super admin's society permissions apply once a society is selected). Society permissions count only where the
 * user has a staff role: residents and guards work in the mobile apps, not here.
 */
export function permissionsFor(user: CurrentUser | null | undefined, societyId: string | null): Set<string> {
  const result = new Set<string>()
  if (!user) return result
  if (user.platformPermissions || user.societyPermissions) {
    for (const p of user.platformPermissions ?? []) {
      if (societyId || p.startsWith('PLATFORM_')) result.add(p)
    }
    if (societyId && staffRolesIn(user, societyId).length > 0) user.societyPermissions?.[societyId]?.forEach((p) => result.add(p))
    return result
  }
  // Backend before V13.
  if (isSuperAdmin(user)) {
    LEGACY_PLATFORM.forEach((p) => result.add(p))
    if (societyId) LEGACY_SOCIETY_ADMIN.forEach((p) => result.add(p))
    return result
  }
  if (societyId && staffRolesIn(user, societyId).length > 0) LEGACY_SOCIETY_ADMIN.forEach((p) => result.add(p))
  return result
}

function roleName(m: Membership): string {
  return m.roleName ?? (m.role === 'SOCIETY_ADMIN' ? 'Society admin' : humanize(m.role))
}

/** "Super admin", or the user's staff roles in the society ("Treasurer, Secretary"). */
export function roleLabel(user: CurrentUser | null | undefined, societyId?: string | null): string {
  if (isSuperAdmin(user)) return 'Super admin'
  const inSociety = staffRolesIn(user, societyId ?? null)
  const roles = inSociety.length > 0 ? inSociety : (user?.memberships ?? []).filter(isStaffMembership)
  const names = [...new Set(roles.map(roleName))]
  return names.length > 0 ? names.join(', ') : 'User'
}
