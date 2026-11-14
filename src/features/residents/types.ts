import type { FlatRef, Instant, LocalDate, UUID } from '@/types/api'

export type Occupancy = 'OWNER' | 'TENANT'
export type ResidentStatus = 'PENDING' | 'ACTIVE' | 'REJECTED' | 'ENDED'

/** residents/dto/ResidentDtos.FamilyMemberResponse */
export interface FamilyMember {
  id: UUID
  flatId: UUID
  name: string
  relation: string
  mobile: string | null
}

/** residents/dto/ResidentDtos.ResidentResponse — one person's membership of one flat (`id` = membership id). */
export interface Resident {
  id: UUID
  userId: UUID
  name: string
  mobile: string
  email: string | null
  flat: FlatRef
  occupancy: Occupancy
  status: ResidentStatus
  primary: boolean
  startDate: LocalDate | null
  endDate: LocalDate | null
  endReason: string | null
  approvedAt: Instant | null
  createdAt: Instant
  familyMembers: FamilyMember[]
}

/** ResidentDtos.CreateResidentRequest */
export interface CreateResidentRequest {
  name: string
  mobile: string
  countryCode?: string
  email?: string | null
  flatId: UUID
  occupancy: Occupancy
  primary?: boolean
  startDate?: LocalDate | null
}

/** ResidentDtos.UpdateResidentRequest */
export interface UpdateResidentRequest {
  name?: string
  email?: string | null
  occupancy?: Occupancy
  primary?: boolean
}

/** ResidentDtos.EndResidencyRequest */
export interface EndResidencyRequest {
  endDate?: LocalDate | null
  reason?: string | null
}

/** ResidentDtos.TransferRequest */
export interface TransferRequest {
  flatId: UUID
  occupancy?: Occupancy
  startDate?: LocalDate | null
  reason?: string | null
}

export interface ResidentListQuery {
  status?: ResidentStatus
  towerId?: string
  flatId?: string
  q?: string
  page?: number
  size?: number
  sort?: string
}
