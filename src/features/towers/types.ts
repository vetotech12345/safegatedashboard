import type { ActiveStatus, Instant, UUID } from '@/types/api'

/** flats/dto/FlatDtos.WingResponse */
export interface Wing {
  id: UUID
  towerId: UUID
  name: string
}

/** flats/dto/FlatDtos.TowerResponse */
export interface Tower {
  id: UUID
  societyId: UUID
  code: string
  name: string
  floorCount: number | null
  status: ActiveStatus
  wings: Wing[]
  createdAt: Instant
}

/** FlatDtos.CreateTowerRequest */
export interface CreateTowerRequest {
  societyId?: UUID
  code: string
  name: string
  floorCount?: number | null
}

/** FlatDtos.UpdateTowerRequest */
export interface UpdateTowerRequest {
  code: string
  name: string
  floorCount?: number | null
  status?: ActiveStatus
}
