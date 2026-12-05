/**
 * Display labels for backend enums. Values and labels match the Java enums
 * (e.g. VisitorEnums.VisitorType#label, Complaint.Category#label) and /config/lookups.
 */
export const VISITOR_STATUS_LABELS: Record<string, string> = {
  PENDING: 'Pending approval',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  PRE_APPROVED: 'Pre-approved',
  CHECKED_IN: 'Inside',
  CHECKED_OUT: 'Exited',
  CANCELLED: 'Cancelled',
  EXPIRED: 'Expired',
}

export const APPROVAL_STATUS_LABELS: Record<string, string> = {
  PENDING: 'Pending',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  CANCELLED: 'Cancelled',
  EXPIRED: 'Expired',
  LEFT_AT_GATE: 'Left at gate',
}

export const MOVEMENT_STATUS_LABELS: Record<string, string> = {
  NOT_ENTERED: 'Not entered',
  INSIDE: 'Inside',
  EXITED: 'Exited',
}

export const VISITOR_TYPE_LABELS: Record<string, string> = {
  GUEST: 'Guest',
  FAMILY: 'Family / Friend',
  SERVICE: 'Service provider',
  DELIVERY: 'Delivery agent',
  CAB: 'Cab',
  OTHER: 'Other',
}

export const VISITOR_SOURCE_LABELS: Record<string, string> = {
  WALK_IN: 'Walk-in',
  INVITATION: 'Invitation',
}

export const DELIVERY_STATUS_LABELS: Record<string, string> = {
  PENDING: 'Pending approval',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  LEFT_AT_GATE: 'Left at gate',
  ENTERED: 'Inside',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
}

export const DELIVERY_CATEGORY_LABELS: Record<string, string> = {
  FOOD: 'Food',
  GROCERY: 'Grocery',
  COURIER: 'Courier',
  ECOMMERCE: 'E-commerce',
  OTHER: 'Other',
}

export const STAFF_CATEGORY_LABELS: Record<string, string> = {
  MAID: 'Maid',
  DRIVER: 'Driver',
  COOK: 'Cook',
  CLEANER: 'Cleaner',
  OTHER: 'Other',
}

export const COMPLAINT_STATUS_LABELS: Record<string, string> = {
  OPEN: 'Open',
  IN_PROGRESS: 'In progress',
  RESOLVED: 'Resolved',
  CLOSED: 'Closed',
}

export const COMPLAINT_CATEGORY_LABELS: Record<string, string> = {
  PLUMBING: 'Plumbing',
  ELECTRICAL: 'Electrical',
  LIFT: 'Lift',
  SECURITY: 'Security',
  HOUSEKEEPING: 'Housekeeping',
  PARKING: 'Parking',
  AMENITIES: 'Amenities',
  OTHER: 'Other',
}

export const NOTICE_CATEGORY_LABELS: Record<string, string> = {
  GENERAL: 'General',
  MAINTENANCE: 'Maintenance',
  EVENT: 'Events',
  FINANCE: 'Finance',
  SAFETY: 'Safety',
}

export const NOTICE_AUDIENCE_LABELS: Record<string, string> = {
  ALL: 'Residents and guards',
  RESIDENTS: 'All residents',
  GUARDS: 'Security guards',
  TOWERS: 'Selected towers',
}

export const RESIDENT_STATUS_LABELS: Record<string, string> = {
  PENDING: 'Pending',
  ACTIVE: 'Active',
  REJECTED: 'Rejected',
  ENDED: 'Moved out',
}

export const OCCUPANCY_LABELS: Record<string, string> = {
  OWNER: 'Owner',
  TENANT: 'Tenant',
}

export const GATE_TYPE_LABELS: Record<string, string> = {
  MAIN: 'Main',
  SERVICE: 'Service',
  PEDESTRIAN: 'Pedestrian',
  VEHICLE: 'Vehicle',
  OTHER: 'Other',
}

export const GUARD_PERMISSION_LABELS: Record<string, string> = {
  VISITOR_ENTRY: 'Visitor entry',
  DELIVERY_ENTRY: 'Delivery entry',
  STAFF_ATTENDANCE: 'Staff attendance',
  VEHICLE_ENTRY: 'Vehicles & parking',
}

export const SUBSCRIPTION_PLAN_LABELS: Record<string, string> = {
  TRIAL: 'Trial',
  BASIC: 'Basic',
  PREMIUM: 'Premium',
}

export const NOTIFICATION_TYPE_LABELS: Record<string, string> = {
  VISITOR_APPROVAL_REQUEST: 'Visitor approval requests',
  VISITOR_APPROVED: 'Visitor approved',
  VISITOR_REJECTED: 'Visitor rejected',
  VISITOR_CHECKED_IN: 'Visitor checked in',
  DELIVERY_ARRIVAL: 'Delivery arrivals',
  DOMESTIC_HELP_ARRIVAL: 'Domestic help arrivals',
  COMPLAINT_UPDATE: 'Complaint updates',
  ANNOUNCEMENT: 'Announcements',
  PARKING_UPDATE: 'Parking updates',
  GENERAL: 'General',
}

/** Options for <select> from a label map. */
export function optionsFrom(labels: Record<string, string>): { value: string; label: string }[] {
  return Object.entries(labels).map(([value, label]) => ({ value, label }))
}

export function labelOf(labels: Record<string, string>, value: string | null | undefined): string {
  if (!value) return '—'
  return labels[value] ?? value
}

/** rbac: RoleType (what a role is for). */
export const ROLE_TYPE_LABELS: Record<string, string> = {
  ADMIN: 'Staff (dashboard)',
  RESIDENT: 'Resident (mobile app)',
  GUARD: 'Guard (mobile app)',
  PLATFORM: 'Platform',
}

/** rbac: roles.category of the templates (custom roles are CUSTOM). */
export const ROLE_CATEGORY_LABELS: Record<string, string> = {
  ADMINISTRATION: 'Administration',
  OPERATIONS: 'Operations',
  COMMITTEE: 'Committee',
  FINANCE: 'Finance',
  SECURITY: 'Security',
  RESIDENT: 'Residents',
  PLATFORM: 'Platform',
  CUSTOM: 'Custom',
}

/** rbac: permission actions (matrix columns). */
export const PERMISSION_ACTION_LABELS: Record<string, string> = {
  VIEW: 'View',
  CREATE: 'Create',
  EDIT: 'Edit',
  DELETE: 'Delete',
  APPROVE: 'Approve',
  EXPORT: 'Export',
  ASSIGN: 'Assign',
  MANAGE: 'Manage',
  USE: 'Use',
}
