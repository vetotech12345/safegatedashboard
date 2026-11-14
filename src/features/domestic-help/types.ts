import type { ActiveStatus, FlatRef, GateRef, Instant, LocalDate, UUID } from '@/types/api'

export type StaffCategory = 'MAID' | 'DRIVER' | 'COOK' | 'CLEANER' | 'OTHER'
export type StaffPresence = 'INSIDE' | 'OUTSIDE'

/** domesticstaff/dto/StaffDtos.StaffResponse */
export interface Staff {
  id: UUID
  name: string
  mobile: string
  category: StaffCategory
  photoUrl: string | null
  assignedFlats: FlatRef[]
  inside: boolean
  lastCheckInAt: Instant | null
  lastCheckOutAt: Instant | null
  workingSince: LocalDate | null
  passNumber: string | null
  status: ActiveStatus
}

/** StaffDtos.StaffRequest (create and update; flatIds replaces assignments when sent) */
export interface StaffRequest {
  societyId?: UUID
  name: string
  mobile: string
  category: StaffCategory
  flatIds?: UUID[]
  passNumber?: string | null
  workingSince?: LocalDate | null
}

/** StaffDtos.AttendanceResponse */
export interface Attendance {
  id: UUID
  staffId: UUID
  staffName: string
  category: StaffCategory
  checkInAt: Instant
  checkOutAt: Instant | null
  gate: GateRef | null
  recordedBy: string | null
  checkOutRecordedBy: string | null
}

export interface StaffListQuery {
  q?: string
  presence?: StaffPresence
  category?: StaffCategory
  page?: number
  size?: number
}
