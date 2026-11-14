import type { ActiveStatus, GateRef, Instant, LocalTime, UUID } from '@/types/api'

/** security/GuardPermission.java. VEHICLE_ENTRY (V9) allows vehicle verification, parking entry/exit and gate payments. */
export type GuardPermission = 'VISITOR_ENTRY' | 'DELIVERY_ENTRY' | 'STAFF_ATTENDANCE' | 'VEHICLE_ENTRY'
export const ALL_GUARD_PERMISSIONS: GuardPermission[] = ['VISITOR_ENTRY', 'DELIVERY_ENTRY', 'STAFF_ATTENDANCE', 'VEHICLE_ENTRY']

export type GateType = 'MAIN' | 'SERVICE' | 'PEDESTRIAN' | 'VEHICLE' | 'OTHER'

/** guards/dto/GuardDtos.AssignmentView */
export interface GuardAssignment {
  id: UUID
  gate: GateRef
  shiftName: string | null
  shiftStart: LocalTime | null
  shiftEnd: LocalTime | null
  shiftLabel: string | null
  active: boolean
  validFrom: Instant
  validUntil: Instant | null
}

/** guards/dto/GuardDtos.GuardResponse */
export interface Guard {
  id: UUID
  societyId: UUID
  userId: UUID
  name: string
  mobile: string
  employeeCode: string | null
  agencyName: string | null
  status: ActiveStatus
  onDuty: boolean
  dutyChangedAt: Instant | null
  permissions: GuardPermission[]
  assignment: GuardAssignment | null
  createdAt: Instant
}

/** GuardDtos.CreateGuardRequest */
export interface CreateGuardRequest {
  societyId?: UUID
  name: string
  mobile: string
  countryCode?: string
  employeeCode?: string | null
  agencyName?: string | null
  permissions?: GuardPermission[]
  gateId?: UUID | null
  shiftName?: string | null
  shiftStart?: LocalTime | null
  shiftEnd?: LocalTime | null
}

/** GuardDtos.UpdateGuardRequest */
export interface UpdateGuardRequest {
  name?: string
  employeeCode?: string | null
  agencyName?: string | null
  permissions?: GuardPermission[]
}

/** GuardDtos.AssignGateRequest */
export interface AssignGateRequest {
  gateId: UUID
  shiftName?: string | null
  shiftStart?: LocalTime | null
  shiftEnd?: LocalTime | null
}

/** GuardDtos.GuardActivityItem */
export interface GuardActivityItem {
  at: Instant
  kind: string
  title: string
  referenceId: UUID | null
  status: string | null
}

/** GuardDtos.GateResponse */
export interface Gate {
  id: UUID
  societyId: UUID
  name: string
  gateType: GateType
  status: ActiveStatus
  createdAt: Instant
}

export interface GateRequest {
  societyId?: UUID
  name: string
  gateType?: GateType | null
}

export interface GuardListQuery {
  status?: ActiveStatus
  q?: string
  page?: number
  size?: number
  sort?: string
}
