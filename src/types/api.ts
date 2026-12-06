/**
 * Shared shapes from the Spring Boot backend (com.mygateapp.common.dto, com.mygateapp.exception).
 * Field names match the Java records exactly.
 */

export type UUID = string
/** ISO-8601 instant in UTC, e.g. 2026-11-04T07:01:03.545641Z */
export type Instant = string
/** ISO local date, e.g. 2026-11-04 */
export type LocalDate = string
/** ISO local time, e.g. 08:00 or 08:00:00 */
export type LocalTime = string

export type ActiveStatus = 'ACTIVE' | 'INACTIVE'

/** common/dto/PageResponse.java */
export interface Page<T> {
  content: T[]
  number: number
  size: number
  totalElements: number
  totalPages: number
  first: boolean
  last: boolean
  numberOfElements: number
  empty: boolean
}

/** exception/ApiError.java */
export interface ApiErrorBody {
  success: false
  code: string
  message: string
  errors: { field: string; message: string }[]
  timestamp?: Instant
  path?: string
}

/** common/dto/Refs.java */
export interface SocietyRef {
  id: UUID
  name: string
  city: string | null
}
export interface FlatRef {
  id: UUID
  tower: string
  wing: string | null
  number: string
  label: string
}
export interface GateRef {
  id: UUID
  name: string
}
export interface UserRef {
  id: UUID
  name: string
}
export interface TimelineEvent {
  title: string
  at: Instant
  actor: string | null
  status: string | null
  description: string | null
}

/** Decimal string with two places + ISO 4217 code, e.g. { amount: "70.80", currency: "INR" }. Never parsed for arithmetic in the UI. */
export interface Money {
  amount: string
  currency: string
}

/** common/dto/StatusRequest.java */
export interface StatusRequest {
  status: ActiveStatus
  reason?: string | null
}

/** Query params shared by paginated list endpoints. `page` is 0-based. */
export interface PageQuery {
  page?: number
  size?: number
  sort?: string
}

/** society/dto/SocietyDtos.LookupItem */
export interface LookupItem {
  code: string
  label: string
  requiresApproval?: boolean
}
