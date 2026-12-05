import type { Instant, LocalDate, UUID } from '@/types/api'

/** reports/dto/DashboardDtos.AdminDashboard — GET /admin/dashboard */
export interface AdminDashboard {
  societyId: UUID
  date: LocalDate
  visitorsToday: number
  pendingVisitorApprovals: number
  visitorsInside: number
  deliveriesToday: number
  pendingDeliveryApprovals: number
  openComplaints: number
  inProgressComplaints: number
  pendingResidentRequests: number
  activeResidents: number
  activeGuards: number
  guardsOnDuty: number
  staffInside: number
  totalFlats: number
  occupiedFlats: number
  generatedAt: Instant
}

/** DashboardDtos.DailyCount */
export interface DailyCount {
  date: LocalDate
  total: number
  breakdown: Record<string, number>
}

/** DashboardDtos.VisitorReport */
export interface VisitorReport {
  from: LocalDate
  to: LocalDate
  total: number
  entered: number
  rejected: number
  invited: number
  byStatus: Record<string, number>
  byType: Record<string, number>
  daily: DailyCount[]
}

/** DashboardDtos.DeliveryReport */
export interface DeliveryReport {
  from: LocalDate
  to: LocalDate
  total: number
  entered: number
  rejected: number
  leftAtGate: number
  byCategory: Record<string, number>
  byStatus: Record<string, number>
  daily: DailyCount[]
}

/** DashboardDtos.ComplaintReport */
export interface ComplaintReport {
  from: LocalDate
  to: LocalDate
  raised: number
  resolved: number
  averageResolutionHours: number | null
  currentlyOpen: number
  byStatus: Record<string, number>
  byCategory: Record<string, number>
  daily: DailyCount[]
}

/** audit/dto/AuditLogResponse */
export interface AuditLog {
  id: UUID
  societyId: UUID | null
  actorUserId: UUID | null
  actorName: string | null
  action: string
  entityType: string
  entityId: UUID | null
  summary: string
  details: string | null
  ipAddress: string | null
  occurredAt: Instant
}

export interface ReportRange {
  /** Optional explicit society (super admin platform reports). Defaults to X-Society-Id. */
  societyId?: string
  from?: LocalDate
  to?: LocalDate
}

export interface AuditQuery {
  /** Super admins may omit it (and send no X-Society-Id) to see every society. */
  societyId?: string
  action?: string
  entityType?: string
  /** One record's history, e.g. a role (entityType ROLE, entityId = the role's id). */
  entityId?: string
  from?: LocalDate
  to?: LocalDate
  page?: number
  size?: number
}
