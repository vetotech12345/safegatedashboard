// DEVELOPMENT ONLY. Roles and permissions as seeded by the backend migrations V13, V14 and V15
// (permission_modules, permissions, roles, role_permissions), for the mock API.

import type { RoleType } from '@/features/auth/types'

export type PermissionScope = 'PLATFORM' | 'SOCIETY' | 'RESIDENT_APP' | 'GUARD_APP'

export interface CatalogPermission {
  code: string
  action: string
  scope: PermissionScope
  description: string
}

export interface CatalogModule {
  groupCode: string
  groupName: string
  code: string
  name: string
  permissions: CatalogPermission[]
}

/** RoleService.ACTIONS: the matrix columns. */
export const PERMISSION_ACTIONS = ['VIEW', 'CREATE', 'EDIT', 'DELETE', 'APPROVE', 'EXPORT', 'ASSIGN', 'MANAGE', 'USE']

type Row = [code: string, action: string, scope: PermissionScope, description: string]
const mod = (groupCode: string, groupName: string, code: string, name: string, rows: Row[]): CatalogModule => ({
  groupCode,
  groupName,
  code,
  name,
  permissions: rows.map(([c, action, scope, description]) => ({ code: c, action, scope, description })),
})

const P = 'PLATFORM'
const S = 'SOCIETY'
const R = 'RESIDENT_APP'
const G = 'GUARD_APP'

/** Modules in catalogue order (permission_modules.sort_order, then permissions.sort_order). */
export const PERMISSION_MODULES: CatalogModule[] = [
  mod(P, 'Platform', 'PLATFORM_SOCIETIES', 'Societies', [
    ['PLATFORM_SOCIETY_CREATE', 'CREATE', P, 'Create societies'],
    ['PLATFORM_SOCIETY_STATUS', 'MANAGE', P, 'Activate / deactivate societies and manage subscriptions'],
  ]),
  mod(P, 'Platform', 'PLATFORM_ADMINS', 'Society administrators', [['PLATFORM_ADMIN_MANAGE', 'MANAGE', P, 'Create and remove society administrators']]),
  mod(P, 'Platform', 'PLATFORM_USERS', 'User accounts', [['PLATFORM_USER_STATUS', 'EDIT', P, 'Activate / deactivate user accounts']]),
  mod(P, 'Platform', 'PLATFORM_ROLES', 'Role templates', [['PLATFORM_ROLE_MANAGE', 'MANAGE', P, 'Create and edit the global role templates']]),
  mod(P, 'Platform', 'PLATFORM_REPORTS', 'Platform statistics', [['PLATFORM_STATS_VIEW', 'VIEW', P, 'View platform-level statistics']]),
  mod(P, 'Platform', 'PLATFORM_SETTINGS', 'Platform settings', [['PLATFORM_SETTINGS_MANAGE', 'MANAGE', P, 'Manage platform configuration']]),
  mod('SOCIETY_MANAGEMENT', 'Society Management', 'SOCIETY_DETAILS', 'Society details & configuration', [
    ['SOCIETY_VIEW', 'VIEW', S, 'View society details and configuration'],
    ['SOCIETY_UPDATE', 'EDIT', S, 'Update society details and configuration'],
  ]),
  mod('SOCIETY_MANAGEMENT', 'Society Management', 'TOWERS_FLATS', 'Towers, wings & flats', [
    ['STRUCTURE_MANAGE', 'MANAGE', S, 'Manage towers, wings and flats'],
  ]),
  mod('SOCIETY_MANAGEMENT', 'Society Management', 'PARKING', 'Parking', [
    ['PARKING_VIEW', 'VIEW', S, 'View parking configuration, areas, availability and rates of the society'],
    ['PARKING_INVENTORY_MANAGE', 'EDIT', S, 'Create and change parking areas and slots'],
    ['PARKING_ALLOCATION_MANAGE', 'ASSIGN', S, 'Allocate slots, issue / revoke permits and decide parking requests'],
    ['PARKING_SETTINGS_MANAGE', 'MANAGE', S, 'Change society parking settings'],
  ]),
  mod('USER_MANAGEMENT', 'User Management', 'ROLES', 'Roles & permissions', [
    ['ROLE_VIEW', 'VIEW', S, 'View roles, their permissions and the users holding them'],
    ['ROLE_ASSIGN', 'ASSIGN', S, 'Assign and remove administrative roles of society users'],
    ['ROLE_MANAGE', 'MANAGE', S, "Create, edit, duplicate and delete the society's custom roles"],
  ]),
  mod('USER_MANAGEMENT', 'User Management', 'RESIDENTS', 'Residents (owners, tenants, family)', [
    ['RESIDENT_VIEW', 'VIEW', S, 'View residents and requests to join a flat'],
    ['RESIDENT_CREATE', 'CREATE', S, 'Add residents to flats'],
    ['RESIDENT_EDIT', 'EDIT', S, 'Edit residents and move them to another flat'],
    ['RESIDENT_DELETE', 'DELETE', S, 'End a residency when a resident moves out'],
    ['RESIDENT_APPROVE', 'APPROVE', S, 'Approve or reject requests to join a flat'],
  ]),
  mod('USER_MANAGEMENT', 'User Management', 'DOMESTIC_HELP', 'Domestic help', [
    ['STAFF_VIEW', 'VIEW', S, 'View all domestic staff of the society'],
    ['STAFF_CREATE', 'CREATE', S, 'Register domestic help'],
    ['STAFF_EDIT', 'EDIT', S, 'Edit domestic help: details, photo, flats and status'],
  ]),
  mod('VISITOR_MANAGEMENT', 'Visitor Management', 'VISITORS', 'Visitors', [
    ['VISITOR_LOG_VIEW', 'VIEW', S, 'View all visitor records of the society'],
  ]),
  mod('VISITOR_MANAGEMENT', 'Visitor Management', 'DELIVERIES', 'Deliveries', [
    ['DELIVERY_LOG_VIEW', 'VIEW', S, 'View all delivery records of the society'],
  ]),
  mod('VISITOR_MANAGEMENT', 'Visitor Management', 'VEHICLE_ENTRY', 'Vehicle entry & parking sessions', [
    ['PARKING_LOG_VIEW', 'VIEW', S, 'View all parking sessions, permits, requests and payments of the society'],
  ]),
  mod('VISITOR_MANAGEMENT', 'Visitor Management', 'VEHICLES', 'Vehicle registry', [
    ['VEHICLE_VIEW', 'VIEW', S, 'View all vehicles registered in the society'],
    ['VEHICLE_CREATE', 'CREATE', S, 'Register vehicles for flats and for the society'],
    ['VEHICLE_EDIT', 'EDIT', S, 'Edit vehicles and switch them on or off'],
    ['VEHICLE_APPROVE', 'APPROVE', S, 'Approve, reject and suspend vehicle registrations'],
  ]),
  mod('SECURITY_MANAGEMENT', 'Security Management', 'GATES', 'Gates', [
    ['GATE_MANAGE', 'MANAGE', S, 'Manage society gates'],
  ]),
  mod('SECURITY_MANAGEMENT', 'Security Management', 'SECURITY_GUARDS', 'Security guards', [
    ['GUARD_VIEW', 'VIEW', S, 'View security guards, their gates and their activity'],
    ['GUARD_CREATE', 'CREATE', S, 'Register security guards'],
    ['GUARD_EDIT', 'EDIT', S, 'Edit guards, their gate permissions and their status'],
    ['GUARD_ASSIGN', 'ASSIGN', S, 'Assign guards to gates and shifts'],
  ]),
  // V16: the office on emergency alerts and the gate pass log.
  mod('SECURITY_MANAGEMENT', 'Security Management', 'EMERGENCY_ALERTS', 'Emergency alerts (SOS)', [
    ['EMERGENCY_ALERT_VIEW', 'VIEW', S, "View the society's emergency alerts (SOS)"],
    ['EMERGENCY_ALERT_MANAGE', 'MANAGE', S, 'Acknowledge and resolve emergency alerts from the office'],
  ]),
  mod('SECURITY_MANAGEMENT', 'Security Management', 'GATE_PASSES', 'Gate & kid exit passes', [
    ['GATE_PASS_LOG_VIEW', 'VIEW', S, 'View the gate pass and kid exit pass log'],
  ]),
  mod('FINANCE', 'Finance & Accounting', 'MAINTENANCE_BILLS', 'Maintenance bills & payments', [
    ['BILL_VIEW', 'VIEW', S, "View every flat's maintenance bills and payments"],
    ['BILL_CREATE', 'CREATE', S, 'Issue maintenance bills'],
    ['BILL_PAYMENT_RECORD', 'EDIT', S, 'Record payments received against maintenance bills'],
    ['BILL_WAIVE', 'APPROVE', S, 'Waive maintenance bills (approve writing off what is due)'],
  ]),
  mod('FINANCE', 'Finance & Accounting', 'PARKING_PAYMENTS', 'Parking rates & payments', [
    ['PARKING_PAYMENT_RECORD', 'CREATE', S, 'Record and confirm parking payments received by the office'],
    ['PARKING_PAYMENT_MANAGE', 'APPROVE', S, 'Refund parking payments and waive parking charges'],
    ['PARKING_RATE_MANAGE', 'MANAGE', S, 'Manage parking rate plans'],
  ]),
  mod('HELPDESK', 'Helpdesk Management', 'COMPLAINTS', 'Complaints', [
    ['COMPLAINT_VIEW', 'VIEW', S, 'View all complaints of the society, including internal notes'],
    ['COMPLAINT_EDIT', 'EDIT', S, 'Reply to complaints, add internal notes and change their status'],
    ['COMPLAINT_ASSIGN', 'ASSIGN', S, 'Assign complaints to staff'],
  ]),
  mod('FACILITY', 'Facility Management', 'AMENITIES', 'Amenities & bookings', [
    ['AMENITY_VIEW', 'VIEW', S, "View every flat's amenity bookings"],
    ['AMENITY_APPROVE', 'APPROVE', S, 'Confirm or reject pending amenity bookings'],
    ['AMENITY_MANAGE', 'MANAGE', S, 'Add and change amenities, their slots and booking rules'],
  ]),
  mod('COMMUNICATION', 'Communication', 'NOTICES', 'Notices & announcements', [
    ['NOTICE_READ', 'VIEW', S, "Read the society's published notices"],
    ['NOTICE_CREATE', 'CREATE', S, 'Draft new notices'],
    ['NOTICE_EDIT', 'EDIT', S, 'Edit notices and their attachments'],
    ['NOTICE_DELETE', 'DELETE', S, 'Delete notices'],
    ['NOTICE_PUBLISH', 'APPROVE', S, 'Publish notices to residents and guards'],
  ]),
  // V16: the office moderates polls and events.
  mod('COMMUNICATION', 'Communication', 'COMMUNITY', 'Polls & events', [
    ['COMMUNITY_VIEW', 'VIEW', S, "View the society's polls and events"],
    ['COMMUNITY_MODERATE', 'MANAGE', S, 'Close polls early and cancel events'],
  ]),
  mod('REPORTS', 'Reports & Analytics', 'SOCIETY_REPORTS', 'Society dashboard & reports', [
    ['REPORT_VIEW', 'VIEW', S, 'View society dashboards and reports'],
    ['REPORT_EXPORT', 'EXPORT', S, 'Download lists and reports as CSV files'],
  ]),
  mod('REPORTS', 'Reports & Analytics', 'PARKING_REPORTS', 'Parking reports', [
    ['PARKING_REPORT_VIEW', 'VIEW', S, 'View parking reports, including revenue'],
  ]),
  mod('REPORTS', 'Reports & Analytics', 'AUDIT_LOGS', 'Audit log', [
    ['AUDIT_VIEW', 'VIEW', S, 'View the society audit log'],
  ]),
  mod('MOBILE_APP', 'Mobile app', 'RESIDENT_APP', 'Resident app', [
    ['FLAT_VIEW_OWN', 'USE', R, 'View own flat details'],
    ['RESIDENT_REQUEST', 'USE', R, 'Request a co-resident or tenant for an owned flat'],
    ['FAMILY_MANAGE', 'USE', R, 'Manage own family members'],
    ['VISITOR_INVITE', 'USE', R, 'Pre-approve visitors for own flat'],
    ['VISITOR_DECIDE', 'USE', R, 'Approve or reject visitors for own flat'],
    ['VISITOR_VIEW_OWN', 'USE', R, 'View visitors of own flat'],
    ['DELIVERY_DECIDE', 'USE', R, 'Approve or reject deliveries for own flat'],
    ['DELIVERY_VIEW_OWN', 'USE', R, 'View deliveries of own flat'],
    ['STAFF_VIEW_OWN', 'USE', R, 'View domestic staff assigned to own flat'],
    ['COMPLAINT_CREATE', 'USE', R, 'Raise complaints for own flat'],
    ['COMPLAINT_VIEW_OWN', 'USE', R, 'View complaints of own flat'],
    ['VEHICLE_REGISTER_OWN', 'USE', R, 'Register and manage vehicles of own flat'],
    ['PARKING_REQUEST', 'USE', R, 'Request parking slots, permits and visitor parking for own flat'],
    ['PARKING_VIEW_OWN', 'USE', R, 'View own allocations, permits, sessions and payments'],
    ['COMMUNITY_PARTICIPATE', 'USE', R, 'Take part in society polls and events and use the resident directory'],
    ['GATE_PASS_CREATE', 'USE', R, 'Create and cancel gate passes for items leaving own flat'],
    ['KID_PASS_CREATE', 'USE', R, 'Create and cancel kid exit passes for children of own flat'],
    ['EMERGENCY_RAISE', 'USE', R, 'Raise and cancel emergency alerts (SOS) for own flat'],
    ['AMENITY_BOOK', 'USE', R, 'View amenities and book or cancel amenity slots for own flat'],
    ['BILL_VIEW_OWN', 'USE', R, 'View maintenance bills and payments of own flat'],
  ]),
  mod('MOBILE_APP', 'Mobile app', 'GUARD_APP', 'Guard app', [
    ['GATE_VISITOR_OPERATE', 'USE', G, 'Register visitors and record their entry / exit'],
    ['GATE_DELIVERY_OPERATE', 'USE', G, 'Register deliveries and record their entry / exit'],
    ['GATE_STAFF_OPERATE', 'USE', G, 'Record domestic staff check-in / check-out'],
    ['GATE_VEHICLE_OPERATE', 'USE', G, 'Verify vehicles, record parking entry / exit and payments at the gate'],
    ['GATE_LOG_VIEW', 'USE', G, 'View gate logs of the assigned society'],
    // V14: emergency response is a guard-app ability, not a staff permission.
    ['EMERGENCY_RESPOND', 'USE', G, 'Acknowledge, respond to and resolve emergency alerts of the society'],
  ]),
]

export const PERMISSION_SCOPE: Record<string, PermissionScope> = Object.fromEntries(
  PERMISSION_MODULES.flatMap((m) => m.permissions.map((p) => [p.code, p.scope])),
)
export const PERMISSION_MODULE: Record<string, CatalogModule> = Object.fromEntries(
  PERMISSION_MODULES.flatMap((m) => m.permissions.map((p) => [p.code, m])),
)
const ALL = PERMISSION_MODULES.flatMap((m) => m.permissions.map((p) => p.code))
const SOCIETY_ALL = ALL.filter((c) => PERMISSION_SCOPE[c] === 'SOCIETY')

export interface RoleSeed {
  code: string
  name: string
  category: string
  type: RoleType
  scope: 'PLATFORM' | 'SOCIETY'
  sortOrder: number
  description: string
  permissions: string[]
}

const words = (s: string) => s.split(/\s+/).filter(Boolean)

/** Built-in roles and the global staff templates (V13, with the V14 EMERGENCY_RESPOND move, the V15 split and V16). */
export const ROLE_SEEDS: RoleSeed[] = [
  { code: 'SUPER_ADMIN', name: 'Super Admin', category: 'PLATFORM', type: 'PLATFORM', scope: 'PLATFORM', sortOrder: 1, description: 'Platform administrator', permissions: [...ALL.filter((c) => PERMISSION_SCOPE[c] === 'PLATFORM'), ...SOCIETY_ALL] },
  { code: 'SOCIETY_ADMIN', name: 'Society Admin', category: 'ADMINISTRATION', type: 'ADMIN', scope: 'SOCIETY', sortOrder: 10, description: 'Administrator of one or more societies', permissions: SOCIETY_ALL },
  { code: 'COMMUNITY_ADMIN', name: 'Community Admin', category: 'ADMINISTRATION', type: 'ADMIN', scope: 'SOCIETY', sortOrder: 20, description: 'Runs community communication, amenities and resident issues', permissions: words('SOCIETY_VIEW RESIDENT_VIEW COMPLAINT_VIEW COMPLAINT_EDIT COMPLAINT_ASSIGN AMENITY_VIEW AMENITY_APPROVE AMENITY_MANAGE NOTICE_READ NOTICE_CREATE NOTICE_EDIT NOTICE_DELETE NOTICE_PUBLISH REPORT_VIEW REPORT_EXPORT COMMUNITY_VIEW COMMUNITY_MODERATE') },
  { code: 'SOCIETY_MANAGER', name: 'Society Manager', category: 'OPERATIONS', type: 'ADMIN', scope: 'SOCIETY', sortOrder: 30, description: 'Day-to-day operations of the society office', permissions: words('SOCIETY_VIEW STRUCTURE_MANAGE PARKING_VIEW PARKING_INVENTORY_MANAGE PARKING_ALLOCATION_MANAGE RESIDENT_VIEW RESIDENT_CREATE RESIDENT_EDIT RESIDENT_DELETE RESIDENT_APPROVE STAFF_VIEW STAFF_CREATE STAFF_EDIT VISITOR_LOG_VIEW DELIVERY_LOG_VIEW PARKING_LOG_VIEW VEHICLE_VIEW VEHICLE_CREATE VEHICLE_EDIT VEHICLE_APPROVE GATE_MANAGE GUARD_VIEW GUARD_CREATE GUARD_EDIT GUARD_ASSIGN COMPLAINT_VIEW COMPLAINT_EDIT COMPLAINT_ASSIGN AMENITY_VIEW AMENITY_APPROVE AMENITY_MANAGE NOTICE_READ NOTICE_CREATE NOTICE_EDIT NOTICE_DELETE NOTICE_PUBLISH REPORT_VIEW REPORT_EXPORT EMERGENCY_ALERT_VIEW EMERGENCY_ALERT_MANAGE GATE_PASS_LOG_VIEW COMMUNITY_VIEW COMMUNITY_MODERATE') },
  { code: 'PRESIDENT', name: 'President / Chairman', category: 'COMMITTEE', type: 'ADMIN', scope: 'SOCIETY', sortOrder: 40, description: 'Committee president / chairman: oversight and approvals', permissions: words('SOCIETY_VIEW PARKING_VIEW ROLE_VIEW RESIDENT_VIEW RESIDENT_CREATE RESIDENT_EDIT RESIDENT_DELETE RESIDENT_APPROVE STAFF_VIEW VISITOR_LOG_VIEW DELIVERY_LOG_VIEW PARKING_LOG_VIEW COMPLAINT_VIEW COMPLAINT_EDIT COMPLAINT_ASSIGN NOTICE_READ NOTICE_CREATE NOTICE_EDIT NOTICE_DELETE NOTICE_PUBLISH REPORT_VIEW REPORT_EXPORT PARKING_REPORT_VIEW AUDIT_VIEW EMERGENCY_ALERT_VIEW GATE_PASS_LOG_VIEW COMMUNITY_VIEW') },
  { code: 'SECRETARY', name: 'Secretary', category: 'COMMITTEE', type: 'ADMIN', scope: 'SOCIETY', sortOrder: 50, description: 'Committee secretary: residents, notices and records', permissions: words('SOCIETY_VIEW SOCIETY_UPDATE ROLE_VIEW RESIDENT_VIEW RESIDENT_CREATE RESIDENT_EDIT RESIDENT_DELETE RESIDENT_APPROVE STAFF_VIEW VISITOR_LOG_VIEW DELIVERY_LOG_VIEW COMPLAINT_VIEW COMPLAINT_EDIT COMPLAINT_ASSIGN AMENITY_VIEW AMENITY_APPROVE AMENITY_MANAGE NOTICE_READ NOTICE_CREATE NOTICE_EDIT NOTICE_DELETE NOTICE_PUBLISH REPORT_VIEW REPORT_EXPORT AUDIT_VIEW COMMUNITY_VIEW COMMUNITY_MODERATE') },
  { code: 'TREASURER', name: 'Treasurer', category: 'FINANCE', type: 'ADMIN', scope: 'SOCIETY', sortOrder: 60, description: 'Finance and accounting management, including approvals', permissions: words('SOCIETY_VIEW PARKING_VIEW RESIDENT_VIEW PARKING_LOG_VIEW BILL_VIEW BILL_CREATE BILL_PAYMENT_RECORD BILL_WAIVE PARKING_PAYMENT_RECORD PARKING_PAYMENT_MANAGE PARKING_RATE_MANAGE NOTICE_READ REPORT_VIEW REPORT_EXPORT PARKING_REPORT_VIEW AUDIT_VIEW') },
  { code: 'ACCOUNTANT', name: 'Accountant', category: 'FINANCE', type: 'ADMIN', scope: 'SOCIETY', sortOrder: 70, description: 'Accounting operations: bills and payments', permissions: words('SOCIETY_VIEW PARKING_VIEW RESIDENT_VIEW PARKING_LOG_VIEW BILL_VIEW BILL_CREATE BILL_PAYMENT_RECORD PARKING_PAYMENT_RECORD NOTICE_READ REPORT_VIEW REPORT_EXPORT PARKING_REPORT_VIEW') },
  { code: 'AUDITOR', name: 'Auditor', category: 'FINANCE', type: 'ADMIN', scope: 'SOCIETY', sortOrder: 80, description: 'Read-only access to financial data, reports and the audit log', permissions: words('SOCIETY_VIEW PARKING_VIEW ROLE_VIEW PARKING_LOG_VIEW BILL_VIEW NOTICE_READ REPORT_VIEW REPORT_EXPORT PARKING_REPORT_VIEW AUDIT_VIEW') },
  { code: 'SECURITY_ADMIN', name: 'Society Security Admin', category: 'SECURITY', type: 'ADMIN', scope: 'SOCIETY', sortOrder: 90, description: 'Configures society security: gates, guards, staff and vehicles', permissions: words('SOCIETY_VIEW PARKING_VIEW RESIDENT_VIEW STAFF_VIEW STAFF_CREATE STAFF_EDIT VISITOR_LOG_VIEW DELIVERY_LOG_VIEW PARKING_LOG_VIEW VEHICLE_VIEW VEHICLE_CREATE VEHICLE_EDIT VEHICLE_APPROVE GATE_MANAGE GUARD_VIEW GUARD_CREATE GUARD_EDIT GUARD_ASSIGN NOTICE_READ REPORT_VIEW REPORT_EXPORT AUDIT_VIEW EMERGENCY_ALERT_VIEW EMERGENCY_ALERT_MANAGE GATE_PASS_LOG_VIEW') },
  { code: 'SECURITY_MANAGER', name: 'Security Manager', category: 'SECURITY', type: 'ADMIN', scope: 'SOCIETY', sortOrder: 100, description: 'Supervises guards, visitor and gate activity', permissions: words('SOCIETY_VIEW PARKING_VIEW RESIDENT_VIEW STAFF_VIEW VISITOR_LOG_VIEW DELIVERY_LOG_VIEW PARKING_LOG_VIEW GUARD_VIEW GUARD_CREATE GUARD_EDIT GUARD_ASSIGN NOTICE_READ REPORT_VIEW REPORT_EXPORT EMERGENCY_ALERT_VIEW EMERGENCY_ALERT_MANAGE GATE_PASS_LOG_VIEW') },
  { code: 'HELPDESK_MANAGER', name: 'Helpdesk Manager', category: 'OPERATIONS', type: 'ADMIN', scope: 'SOCIETY', sortOrder: 110, description: 'Handles complaints and the helpdesk', permissions: words('SOCIETY_VIEW RESIDENT_VIEW COMPLAINT_VIEW COMPLAINT_EDIT COMPLAINT_ASSIGN NOTICE_READ REPORT_VIEW REPORT_EXPORT') },
  { code: 'FACILITY_MANAGER', name: 'Facility Manager', category: 'OPERATIONS', type: 'ADMIN', scope: 'SOCIETY', sortOrder: 120, description: 'Amenities, facility maintenance and parking inventory', permissions: words('SOCIETY_VIEW PARKING_VIEW PARKING_INVENTORY_MANAGE RESIDENT_VIEW STAFF_VIEW COMPLAINT_VIEW COMPLAINT_EDIT COMPLAINT_ASSIGN AMENITY_VIEW AMENITY_APPROVE AMENITY_MANAGE NOTICE_READ REPORT_VIEW REPORT_EXPORT') },
  { code: 'UTILITY_MANAGER', name: 'Utility Manager', category: 'OPERATIONS', type: 'ADMIN', scope: 'SOCIETY', sortOrder: 130, description: 'Utilities: outage notices and utility complaints', permissions: words('SOCIETY_VIEW RESIDENT_VIEW COMPLAINT_VIEW COMPLAINT_EDIT COMPLAINT_ASSIGN NOTICE_READ NOTICE_CREATE NOTICE_EDIT NOTICE_DELETE NOTICE_PUBLISH REPORT_VIEW REPORT_EXPORT') },
  { code: 'READ_ONLY_ADMIN', name: 'Read-Only Admin', category: 'ADMINISTRATION', type: 'ADMIN', scope: 'SOCIETY', sortOrder: 140, description: 'Read-only access to the society administration', permissions: words('SOCIETY_VIEW PARKING_VIEW ROLE_VIEW RESIDENT_VIEW STAFF_VIEW VISITOR_LOG_VIEW DELIVERY_LOG_VIEW PARKING_LOG_VIEW VEHICLE_VIEW GUARD_VIEW BILL_VIEW COMPLAINT_VIEW AMENITY_VIEW NOTICE_READ REPORT_VIEW PARKING_REPORT_VIEW AUDIT_VIEW EMERGENCY_ALERT_VIEW GATE_PASS_LOG_VIEW COMMUNITY_VIEW') },
  { code: 'GUARD', name: 'Security Guard', category: 'SECURITY', type: 'GUARD', scope: 'SOCIETY', sortOrder: 200, description: 'Security guard operating a society gate', permissions: words('PARKING_VIEW NOTICE_READ GATE_VISITOR_OPERATE GATE_DELIVERY_OPERATE GATE_STAFF_OPERATE GATE_VEHICLE_OPERATE GATE_LOG_VIEW EMERGENCY_RESPOND') },
  { code: 'RESIDENT', name: 'Resident (Owner / Tenant)', category: 'RESIDENT', type: 'RESIDENT', scope: 'SOCIETY', sortOrder: 300, description: 'Owner or tenant living in a flat', permissions: words('PARKING_VIEW NOTICE_READ FLAT_VIEW_OWN RESIDENT_REQUEST FAMILY_MANAGE VISITOR_INVITE VISITOR_DECIDE VISITOR_VIEW_OWN DELIVERY_DECIDE DELIVERY_VIEW_OWN STAFF_VIEW_OWN COMPLAINT_CREATE COMPLAINT_VIEW_OWN VEHICLE_REGISTER_OWN PARKING_REQUEST PARKING_VIEW_OWN COMMUNITY_PARTICIPATE GATE_PASS_CREATE KID_PASS_CREATE EMERGENCY_RAISE AMENITY_BOOK BILL_VIEW_OWN') },
]
