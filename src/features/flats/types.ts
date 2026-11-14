import type { ActiveStatus, Instant, LocalDate, UUID } from '@/types/api'

/** flats/dto/FlatDtos.OccupantView */
export interface Occupant {
  membershipId: UUID
  userId: UUID
  name: string
  occupancy: string
  status: string
  primary: boolean
}

/** flats/dto/FlatDtos.FlatResponse */
export interface Flat {
  id: UUID
  societyId: UUID
  towerId: UUID
  towerCode: string
  towerName: string
  wingId: UUID | null
  wingName: string | null
  floorNumber: number
  flatNumber: string
  label: string
  flatType: string | null
  areaSqft: number | null
  status: ActiveStatus
  /**
   * Current occupants. Only GET /flats/{id} fills this; list, create-update and status responses send
   * null (FlatService.java). Use useOccupancyIndex() for occupancy in lists.
   */
  occupants: Occupant[] | null
  createdAt: Instant
}

/** FlatDtos.CreateFlatRequest */
export interface CreateFlatRequest {
  towerId: UUID
  wingId?: UUID | null
  floorNumber: number
  flatNumber: string
  flatType?: string | null
  areaSqft?: number | null
}

/** FlatDtos.UpdateFlatRequest */
export type UpdateFlatRequest = Omit<CreateFlatRequest, 'towerId'>

/** FlatDtos.BulkCreateFlatsRequest */
export interface BulkCreateFlatsRequest {
  towerId: UUID
  wingId?: UUID | null
  fromFloor: number
  toFloor: number
  unitsPerFloor: number
  flatType?: string | null
}

/** FlatDtos.BulkCreateFlatsResponse */
export interface BulkCreateFlatsResponse {
  created: number
  skipped: number
  skippedNumbers: string[]
}

/** FlatDtos.OccupancyRecord */
export interface OccupancyRecord {
  membershipId: UUID
  userId: UUID
  name: string
  occupancy: string
  status: string
  startDate: LocalDate | null
  endDate: LocalDate | null
  endReason: string | null
  createdAt: Instant
}

export interface FlatListQuery {
  towerId?: string
  wingId?: string
  status?: ActiveStatus
  q?: string
  page?: number
  size?: number
  sort?: string
}
