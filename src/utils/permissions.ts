import type { CurrentUser, Membership, Role } from '@/features/auth/types'

/**
 * Permission codes from com.mygateapp.security.Permission, with role grants copied from
 * migrations V8__seed_roles_and_permissions.sql and V9__vehicles_and_parking.sql.
 *
 * Used ONLY to hide navigation and buttons the user cannot use. The backend checks every
 * request itself; this table is never an authorization boundary.
 */
export const SOCIETY_ADMIN_PERMISSIONS = [
  'SOCIETY_VIEW',
  'SOCIETY_UPDATE',
  'STRUCTURE_MANAGE',
  'RESIDENT_VIEW',
  'RESIDENT_MANAGE',
  'GUARD_MANAGE',
  'GATE_MANAGE',
  'VISITOR_LOG_VIEW',
  'DELIVERY_LOG_VIEW',
  'STAFF_VIEW',
  'STAFF_MANAGE',
  'COMPLAINT_MANAGE',
  'NOTICE_MANAGE',
  'NOTICE_READ',
  'REPORT_VIEW',
  'AUDIT_VIEW',
  // V9: vehicles and parking (granted to SOCIETY_ADMIN and SUPER_ADMIN)
  'PARKING_VIEW',
  'PARKING_SETTINGS_MANAGE',
  'PARKING_INVENTORY_MANAGE',
  'PARKING_ALLOCATION_MANAGE',
  'VEHICLE_MANAGE',
  'PARKING_RATE_MANAGE',
  'PARKING_PAYMENT_MANAGE',
  'PARKING_LOG_VIEW',
  'PARKING_REPORT_VIEW',
] as const

/**
 * PROPOSED codes for mock-first features the backend does not have yet. They are NOT in V8/V9: rename them to the
 * backend's codes when its migration lands. Granted to society admins (and super admins in a society) like the rest.
 */
export const PROPOSED_SOCIETY_ADMIN_PERMISSIONS = [
  // SOS / emergency alerts (docs/audit-dashboard.md §3, C5)
  'EMERGENCY_ALERT_VIEW',
  'EMERGENCY_ALERT_MANAGE',
  // Polls & events moderation (MISSING_BACKEND_APIS #15)
  'COMMUNITY_VIEW',
  'COMMUNITY_MODERATE',
  // Gate pass & kid exit pass log, read-only (MISSING_BACKEND_APIS #16)
  'GATE_PASS_LOG_VIEW',
  // Amenity booking (docs/contracts/amenities.md)
  'AMENITY_VIEW',
  'AMENITY_MANAGE',
  'AMENITY_BOOKING_MANAGE',
  // Maintenance billing (docs/contracts/billing.md)
  'BILLING_VIEW',
  'BILLING_MANAGE',
  'BILLING_PAYMENT_RECORD',
] as const

const ALL_SOCIETY_ADMIN_PERMISSIONS = [...SOCIETY_ADMIN_PERMISSIONS, ...PROPOSED_SOCIETY_ADMIN_PERMISSIONS]

export const PLATFORM_PERMISSIONS = [
  'PLATFORM_SOCIETY_CREATE',
  'PLATFORM_SOCIETY_STATUS',
  'PLATFORM_ADMIN_MANAGE',
  'PLATFORM_STATS_VIEW',
  'PLATFORM_SETTINGS_MANAGE',
  'PLATFORM_USER_STATUS',
] as const

export type SocietyPermission = (typeof SOCIETY_ADMIN_PERMISSIONS)[number] | (typeof PROPOSED_SOCIETY_ADMIN_PERMISSIONS)[number]
export type PlatformPermission = (typeof PLATFORM_PERMISSIONS)[number]
export type Permission = SocietyPermission | PlatformPermission

/** Static copy of V8 for the read-only "Role permissions" page. */
export const ROLE_PERMISSION_MATRIX: { role: Role; scope: 'PLATFORM' | 'SOCIETY'; description: string; permissions: readonly string[] }[] = [
  {
    role: 'SUPER_ADMIN',
    scope: 'PLATFORM',
    description: 'Platform administrator',
    permissions: [...PLATFORM_PERMISSIONS, ...SOCIETY_ADMIN_PERMISSIONS],
  },
  {
    role: 'SOCIETY_ADMIN',
    scope: 'SOCIETY',
    description: 'Administrator of one or more societies',
    permissions: SOCIETY_ADMIN_PERMISSIONS,
  },
  {
    role: 'RESIDENT',
    scope: 'SOCIETY',
    description: 'Owner or tenant living in a flat (mobile app)',
    permissions: [
      'FLAT_VIEW_OWN',
      'RESIDENT_REQUEST',
      'FAMILY_MANAGE',
      'VISITOR_INVITE',
      'VISITOR_DECIDE',
      'VISITOR_VIEW_OWN',
      'DELIVERY_DECIDE',
      'DELIVERY_VIEW_OWN',
      'STAFF_VIEW_OWN',
      'COMPLAINT_CREATE',
      'COMPLAINT_VIEW_OWN',
      'NOTICE_READ',
      'PARKING_VIEW',
      'VEHICLE_REGISTER_OWN',
      'PARKING_REQUEST',
      'PARKING_VIEW_OWN',
    ],
  },
  {
    role: 'GUARD',
    scope: 'SOCIETY',
    description: 'Security guard operating a society gate (mobile app)',
    permissions: ['GATE_VISITOR_OPERATE', 'GATE_DELIVERY_OPERATE', 'GATE_STAFF_OPERATE', 'GATE_LOG_VIEW', 'NOTICE_READ', 'PARKING_VIEW', 'GATE_VEHICLE_OPERATE'],
  },
]

export function isSuperAdmin(user: CurrentUser | null | undefined): boolean {
  return !!user?.roles?.includes('SUPER_ADMIN')
}

/** Societies where the user is an active society admin. */
export function adminMemberships(user: CurrentUser | null | undefined): Membership[] {
  return (user?.memberships ?? []).filter((m) => m.role === 'SOCIETY_ADMIN' && m.status === 'ACTIVE')
}

/** Only super admins and active society admins may use the dashboard. */
export function canUseDashboard(user: CurrentUser | null | undefined): boolean {
  if (!user || user.status !== 'ACTIVE') return false
  return isSuperAdmin(user) || adminMemberships(user).length > 0
}

/** Permissions the user has in `societyId` (null = platform-level only). */
export function permissionsFor(user: CurrentUser | null | undefined, societyId: string | null): Set<Permission> {
  const result = new Set<Permission>()
  if (!user) return result
  if (isSuperAdmin(user)) {
    PLATFORM_PERMISSIONS.forEach((p) => result.add(p))
    if (societyId) ALL_SOCIETY_ADMIN_PERMISSIONS.forEach((p) => result.add(p))
    return result
  }
  if (societyId && adminMemberships(user).some((m) => m.societyId === societyId)) {
    ALL_SOCIETY_ADMIN_PERMISSIONS.forEach((p) => result.add(p))
  }
  return result
}

export function roleLabel(user: CurrentUser | null | undefined): string {
  if (isSuperAdmin(user)) return 'Super admin'
  if (adminMemberships(user).length > 0) return 'Society admin'
  return 'User'
}
