import type { FlatRef, GateRef, SocietyRef, UUID } from '@/types/api'

/** security/Role.java */
export type Role = 'SUPER_ADMIN' | 'SOCIETY_ADMIN' | 'RESIDENT' | 'GUARD'

/** users/dto/UserMeResponse.MembershipView */
export interface Membership {
  societyId: UUID
  societyName: string
  role: Role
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
