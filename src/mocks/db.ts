// DEVELOPMENT ONLY. In-memory data store for the mock API (never bundled in production builds).
// Rows model the backend's tables loosely; handlers map them to the real DTO shapes.

import type { Role, RoleType } from '@/features/auth/types'
import type { Society, SocietySettings, PlatformSetting } from '@/features/societies/types'
import type { AuditLog } from '@/features/reports/types'
import type { ActiveStatus, TimelineEvent } from '@/types/api'
import type { NotificationReferenceType } from '@/features/notifications/api'
import type { ParkingState } from './parkingDb'
import type { SosState } from './sosDb'
import type { CommunityState } from './communityDb'
import type { PassesState } from './passesDb'
import type { AmenitiesState } from './amenitiesDb'
import type { BillingState } from './billingDb'

export interface UserRow {
  id: string
  name: string | null
  mobile: string
  countryCode: string
  email: string | null
  status: 'ACTIVE' | 'INACTIVE'
  superAdmin: boolean
  profileComplete: boolean
  createdAt: string
}

export interface MembershipRow {
  id: string
  userId: string
  societyId: string
  /** Role code: built-in, a template (TREASURER, …) or a society's custom role (CR_…). */
  role: Role
  status: 'ACTIVE' | 'INACTIVE'
  createdAt: string
  /** Who gave the role (role management API). */
  assignedBy?: string | null
}

/** roles + role_permissions (V13/V14). `societyId` set = the society's custom role. */
export interface RoleRow {
  id: string
  code: string
  name: string
  description: string | null
  category: string
  type: RoleType
  scope: 'PLATFORM' | 'SOCIETY'
  societyId: string | null
  /** Shipped with the platform (built-in roles and templates). */
  system: boolean
  status: 'ACTIVE' | 'INACTIVE'
  sortOrder: number
  permissions: string[]
  version: number
  createdAt: string
  updatedAt: string | null
}

export interface TowerRow {
  id: string
  societyId: string
  code: string
  name: string
  floorCount: number | null
  status: ActiveStatus
  createdAt: string
}

export interface WingRow {
  id: string
  towerId: string
  name: string
}

export interface FlatRow {
  id: string
  societyId: string
  towerId: string
  wingId: string | null
  floorNumber: number
  flatNumber: string
  flatType: string | null
  areaSqft: number | null
  status: ActiveStatus
  createdAt: string
}

export interface ResidencyRow {
  id: string
  userId: string
  societyId: string
  flatId: string
  occupancy: 'OWNER' | 'TENANT'
  status: 'PENDING' | 'ACTIVE' | 'REJECTED' | 'ENDED'
  primary: boolean
  startDate: string | null
  endDate: string | null
  endReason: string | null
  approvedAt: string | null
  createdAt: string
}

export interface FamilyRow {
  id: string
  userId: string
  flatId: string
  name: string
  relation: string
  mobile: string | null
}

export interface GateRow {
  id: string
  societyId: string
  name: string
  gateType: 'MAIN' | 'SERVICE' | 'PEDESTRIAN' | 'VEHICLE' | 'OTHER'
  status: ActiveStatus
  createdAt: string
}

export interface GuardRow {
  id: string
  societyId: string
  userId: string
  employeeCode: string | null
  agencyName: string | null
  status: ActiveStatus
  onDuty: boolean
  dutyChangedAt: string | null
  permissions: ('VISITOR_ENTRY' | 'DELIVERY_ENTRY' | 'STAFF_ATTENDANCE' | 'VEHICLE_ENTRY')[]
  createdAt: string
}

export interface AssignmentRow {
  id: string
  guardId: string
  gateId: string
  shiftName: string | null
  shiftStart: string | null
  shiftEnd: string | null
  active: boolean
  validFrom: string
  validUntil: string | null
}

export interface DutyLogRow {
  id: string
  guardId: string
  startedAt: string
  endedAt: string | null
}

export interface VisitorRow {
  id: string
  societyId: string
  name: string
  mobile: string
  type: 'GUEST' | 'FAMILY' | 'SERVICE' | 'DELIVERY' | 'CAB' | 'OTHER'
  flatId: string
  gateId: string | null
  purpose: string | null
  approvalStatus: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED' | 'EXPIRED'
  movementStatus: 'NOT_ENTERED' | 'INSIDE' | 'EXITED'
  source: 'WALK_IN' | 'INVITATION'
  requestedAt: string
  decidedAt: string | null
  decidedBy: string | null
  rejectionReason: string | null
  entryAt: string | null
  exitAt: string | null
  vehicleNumber: string | null
  createdBy: string | null
  createdByGuardId: string | null
  passCode: string | null
  validFrom: string | null
  validUntil: string | null
  guestCount: number
  notes: string | null
  history: TimelineEvent[]
}

export interface DeliveryRow {
  id: string
  societyId: string
  category: 'FOOD' | 'GROCERY' | 'COURIER' | 'ECOMMERCE' | 'OTHER'
  company: string
  agentName: string | null
  agentMobile: string | null
  flatId: string
  gateId: string | null
  approvalStatus: 'PENDING' | 'APPROVED' | 'REJECTED' | 'LEFT_AT_GATE' | 'CANCELLED'
  movementStatus: 'NOT_ENTERED' | 'INSIDE' | 'EXITED'
  requestedAt: string
  requiresApproval: boolean
  decidedAt: string | null
  decidedBy: string | null
  entryAt: string | null
  exitAt: string | null
  packageCount: number
  notes: string | null
  createdByGuardId: string | null
  history: TimelineEvent[]
}

export interface StaffRow {
  /** Who registered the person: DomesticStaffService lets them add the first photo. */
  createdBy?: string | null
  id: string
  societyId: string
  name: string
  mobile: string
  category: 'MAID' | 'DRIVER' | 'COOK' | 'CLEANER' | 'OTHER'
  photoUrl: string | null
  passNumber: string | null
  workingSince: string | null
  status: ActiveStatus
  flatIds: string[]
  createdAt: string
}

export interface AttendanceRow {
  id: string
  societyId: string
  staffId: string
  checkInAt: string
  checkOutAt: string | null
  gateId: string | null
  recordedBy: string | null
  recordedByGuardId: string | null
  checkOutRecordedBy: string | null
}

export interface ComplaintCommentRow {
  id: string
  authorName: string
  body: string
  internal: boolean
  createdAt: string
}

export interface ComplaintRow {
  id: string
  societyId: string
  ticketNumber: string
  category: 'PLUMBING' | 'ELECTRICAL' | 'LIFT' | 'SECURITY' | 'HOUSEKEEPING' | 'PARKING' | 'AMENITIES' | 'OTHER'
  title: string
  description: string
  attachments: string[]
  createdAt: string
  updatedAt: string
  status: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED'
  adminRemarks: string | null
  flatId: string
  raisedByUserId: string
  assignedToUserId: string | null
  resolvedAt: string | null
  closedAt: string | null
  history: TimelineEvent[]
  comments: ComplaintCommentRow[]
}

export interface NoticeRow {
  /** Who created it: NoticeService lets staff who may only create notices attach files to their own draft. */
  createdBy?: string | null
  id: string
  societyId: string
  title: string
  body: string
  category: 'GENERAL' | 'MAINTENANCE' | 'EVENT' | 'FINANCE' | 'SAFETY'
  publishedAt: string | null
  postedBy: string
  important: boolean
  audienceType: 'ALL' | 'RESIDENTS' | 'GUARDS' | 'TOWERS'
  towerIds: string[]
  status: 'DRAFT' | 'PUBLISHED'
  attachments: { id: string; name: string; url: string; size: string }[]
  createdAt: string
  updatedAt: string
  deleted: boolean
}

export interface NotificationRow {
  id: string
  userId: string
  type: string
  title: string
  body: string
  createdAt: string
  read: boolean
  referenceId: string | null
  referenceType: NotificationReferenceType | null
}

export interface SessionRow {
  userId: string
  accessToken: string
  accessExpiresAt: number
  refreshToken: string
  refreshExpiresAt: number
  revoked: boolean
  /** Rotated-out refresh tokens of this session; presenting one revokes the session (reuse detection). */
  usedRefreshTokens: string[]
}

export interface OtpRow {
  requestId: string
  mobile: string
  createdAt: number
  attemptsLeft: number
}

export interface MockDb {
  version: number
  seededAt: string
  users: UserRow[]
  memberships: MembershipRow[]
  /** Built-in roles, templates and custom roles with their permissions (V13/V14). */
  roles: RoleRow[]
  societies: Society[]
  settings: (SocietySettings & { societyId: string })[]
  towers: TowerRow[]
  wings: WingRow[]
  flats: FlatRow[]
  residencies: ResidencyRow[]
  family: FamilyRow[]
  gates: GateRow[]
  guards: GuardRow[]
  assignments: AssignmentRow[]
  dutyLogs: DutyLogRow[]
  visitors: VisitorRow[]
  deliveries: DeliveryRow[]
  staff: StaffRow[]
  attendance: AttendanceRow[]
  complaints: ComplaintRow[]
  notices: NoticeRow[]
  noticeReads: { noticeId: string; userId: string }[]
  notifications: NotificationRow[]
  notificationPrefs: Record<string, Record<string, boolean>>
  audit: AuditLog[]
  platformSettings: PlatformSetting[]
  sessions: SessionRow[]
  otps: OtpRow[]
  /** Next time (epoch ms) the gate simulator acts. */
  nextSimulationAt: number
  complaintCounter: number
  /** Vehicles & parking (V9). */
  parking: ParkingState
  /** SOS / emergency alerts (proposed contract). */
  sos: SosState
  /** Polls and society events (proposed contract). */
  community: CommunityState
  /** Gate passes and kid exit passes (proposed contract). */
  passes: PassesState
  /** Amenity booking (contract proposed in docs/contracts/amenities.md). */
  amenities: AmenitiesState
  /** Maintenance billing (contract proposed in docs/contracts/billing.md). Amounts in integer paise. */
  billing: BillingState
}

export const MOCK_DB_VERSION = 11
