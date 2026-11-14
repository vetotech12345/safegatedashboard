import type { Instant, LocalDate, LookupItem, UUID } from '@/types/api'
import type { Role } from '@/features/auth/types'

export type SocietyStatus = 'ACTIVE' | 'INACTIVE'
export type SubscriptionPlan = 'TRIAL' | 'BASIC' | 'PREMIUM'

/** society/dto/SocietyDtos.SocietyResponse */
export interface Society {
  id: UUID
  code: string
  name: string
  addressLine1: string
  addressLine2: string | null
  city: string
  state: string
  pinCode: string
  country: string | null
  contactPhone: string | null
  contactEmail: string | null
  timeZone: string | null
  status: SocietyStatus
  subscriptionPlan: SubscriptionPlan
  subscriptionValidUntil: LocalDate | null
  createdAt: Instant
  updatedAt: Instant
}

/** SocietyDtos.CreateSocietyRequest */
export interface CreateSocietyRequest {
  code: string
  name: string
  addressLine1: string
  addressLine2?: string | null
  city: string
  state: string
  pinCode: string
  country?: string | null
  contactPhone?: string | null
  contactEmail?: string | null
  timeZone?: string | null
  subscriptionPlan?: SubscriptionPlan | null
  subscriptionValidUntil?: LocalDate | null
}

/** SocietyDtos.UpdateSocietyRequest (code cannot change) */
export type UpdateSocietyRequest = Omit<CreateSocietyRequest, 'code' | 'subscriptionPlan' | 'subscriptionValidUntil'>

/** SocietyDtos.UpdateSocietyStatusRequest */
export interface UpdateSocietyStatusRequest {
  status: SocietyStatus
  subscriptionPlan?: SubscriptionPlan | null
  subscriptionValidUntil?: LocalDate | null
  reason?: string | null
}

export type DeliveryCategoryCode = 'FOOD' | 'GROCERY' | 'COURIER' | 'ECOMMERCE' | 'OTHER'

/** SocietyDtos.SettingsDto */
export interface SocietySettings {
  maxInviteValidityHours: number
  approvalTimeoutSeconds: number
  pendingVisitorExpiryMinutes: number
  visitorRetentionDays: number
  visitPurposes: string[]
  deliveryCompanies: string[]
  deliveryApprovalRules: Partial<Record<DeliveryCategoryCode, boolean>>
}

/** SocietyDtos.MemberResponse */
export interface SocietyMember {
  userId: UUID
  name: string
  mobile: string
  email: string | null
  role: Role
  status: string
  since: Instant
}

/** SocietyDtos.AddSocietyAdminRequest */
export interface AddSocietyAdminRequest {
  name: string
  mobile: string
  countryCode?: string
  email?: string | null
}

/** SocietyDtos.PlatformStatsResponse */
export interface PlatformStats {
  totalSocieties: number
  activeSocieties: number
  inactiveSocieties: number
  activeResidents: number
  activeGuards: number
  activeSocietyAdmins: number
  totalUsers: number
}

/** SocietyDtos.PlatformSettingDto */
export interface PlatformSetting {
  key: string
  value: string
  description: string | null
  updatedAt: Instant
}

/** SocietyDtos.LookupsResponse — GET /config/lookups */
export interface Lookups {
  visitorTypes: LookupItem[]
  deliveryCategories: LookupItem[]
  staffCategories: LookupItem[]
  complaintCategories: LookupItem[]
  noticeCategories: LookupItem[]
  visitPurposes: string[]
  deliveryCompanies: string[]
  maxInviteValidityHours: number
  approvalTimeoutSeconds: number
}

export interface SocietyListQuery {
  q?: string
  status?: SocietyStatus
  page?: number
  size?: number
  sort?: string
}
