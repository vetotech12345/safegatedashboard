import type { FlatRef, GateRef, SocietyRef, UUID } from '@/types/api'

/** The four roles every installation has (security/Role.java). */
export type BuiltInRole = 'SUPER_ADMIN' | 'SOCIETY_ADMIN' | 'RESIDENT' | 'GUARD'

/**
 * A role code. Besides the built-in roles there are staff role templates (TREASURER, HELPDESK_MANAGER, …) and roles
 * a society creates itself (codes such as CR_7KQ2M9XWPA), so any string may arrive.
 */
export type Role = BuiltInRole | (string & {})

/**
 * security/RoleType.java: what a role is for. ADMIN roles (Society Admin, the staff templates, custom roles) use this
 * dashboard; RESIDENT and GUARD roles use the mobile app; PLATFORM is the super admin.
 */
export type RoleType = 'PLATFORM' | 'ADMIN' | 'GUARD' | 'RESIDENT'

/** users/dto/UserMeResponse.MembershipView */
export interface Membership {
  societyId: UUID
  societyName: string
  /** Role code. */
  role: Role
  /** Display name of the role (backend V13+). */
  roleName?: string
  /** Backend V13+; older backends leave it out. */
  roleType?: RoleType | null
  status: string
}

/** users/dto/UserMeResponse.java — GET /users/me */
export interface CurrentUser {
  id: UUID
  name: string | null
  mobile: string
  countryCode: string
  email: string | null
  /** Role for the active society, precedence RESIDENT > GUARD > SOCIETY_ADMIN. Do not use for admin access. */
  role: Role | null
  roles: Role[]
  status: string
  profileComplete: boolean
  avatarUrl: string | null
  activeSocietyId: UUID | null
  resident: {
    society: SocietyRef
    flats: FlatRef[]
    primaryFlatId: UUID | null
    occupancy: string | null
    familyMembers: { id: UUID; name: string; relation: string; mobile: string | null }[]
  } | null
  guard: {
    id: UUID
    society: SocietyRef
    gate: GateRef | null
    shift: string | null
    onDuty: boolean
    permissions: string[]
  } | null
  memberships: Membership[]
  /** Backend V13+: platform permission codes (super admins only; they apply in every society). */
  platformPermissions?: string[]
  /** Backend V13+: permission codes per society from the user's active roles there. */
  societyPermissions?: Record<UUID, string[]>
}

/** auth/dto/AuthDtos.OtpChallengeResponse */
export interface OtpChallenge {
  requestId: string
  resendAfterSeconds: number
  expiresInSeconds: number
}

export interface UpdateProfileRequest {
  name: string
  email: string | null
}

export type NotificationPreferences = Record<string, boolean>
