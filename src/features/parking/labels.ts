/** Display labels for the backend's parking enums (values are the Java enum names). */

export const VEHICLE_TYPE_LABELS: Record<string, string> = {
  CAR: 'Car',
  BIKE: 'Bike',
  SCOOTER: 'Scooter',
  OTHER: 'Other',
}

export const VEHICLE_CATEGORY_LABELS: Record<string, string> = {
  RESIDENT: 'Resident',
  VISITOR: 'Visitor',
  PAID: 'Paid parking',
  SOCIETY: 'Society',
  STAFF: 'Staff',
  SERVICE: 'Service',
  EMERGENCY: 'Emergency',
}

export const REGISTRATION_STATUS_LABELS: Record<string, string> = {
  NOT_SUBMITTED: 'Draft (not submitted)',
  PENDING: 'Pending approval',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  SUSPENDED: 'Suspended',
}

export const NUMBER_FORMAT_LABELS: Record<string, string> = {
  INDIA: 'Indian number plate',
  GENERIC: 'Any format (4–13 letters/digits)',
}

export const PARKING_USAGE_LABELS: Record<string, string> = {
  RESIDENT: 'Resident',
  VISITOR: 'Visitor',
  PAID: 'Paid',
  SOCIETY: 'Society',
  STAFF: 'Staff',
  SERVICE: 'Service',
  EMERGENCY: 'Emergency',
  COMMON: 'Common (flexible)',
  RESERVED: 'Society reserved',
}

export const SLOT_STATUS_LABELS: Record<string, string> = {
  AVAILABLE: 'Available',
  OCCUPIED: 'Occupied',
  RESERVED: 'Reserved / allocated',
  BLOCKED: 'Out of service',
}

export const OPERATIONAL_STATUS_LABELS: Record<string, string> = {
  ACTIVE: 'In service',
  OUT_OF_SERVICE: 'Out of service',
}

export const ALLOCATION_TYPE_LABELS: Record<string, string> = {
  PERMANENT: 'Permanent',
  TEMPORARY: 'Temporary',
  VISITOR: 'Visitor',
  PAID: 'Paid',
  SOCIETY: 'Society',
}

export const ALLOCATION_STATUS_LABELS: Record<string, string> = {
  ACTIVE: 'Active',
  PENDING: 'Awaiting payment',
  SUSPENDED: 'Suspended',
  EXPIRED: 'Expired',
  REVOKED: 'Cancelled',
}

export const PERMIT_TYPE_LABELS: Record<string, string> = {
  RESIDENT: 'Resident',
  TEMPORARY: 'Temporary',
  VISITOR: 'Visitor',
  PAID_MONTHLY: 'Paid monthly',
  SOCIETY: 'Society',
  STAFF: 'Staff',
  SERVICE: 'Service',
  EMERGENCY: 'Emergency',
}

export const PERMIT_STATUS_LABELS: Record<string, string> = {
  ACTIVE: 'Active',
  PENDING_PAYMENT: 'Awaiting payment',
  EXPIRED: 'Expired',
  REVOKED: 'Revoked',
  SUSPENDED: 'Suspended',
}

export const REQUEST_TYPE_LABELS: Record<string, string> = {
  ADDITIONAL_SLOT: 'Additional slot',
  TEMPORARY_PERMIT: 'Temporary permit',
  VISITOR_SLOT: 'Visitor parking',
  PAID_PERMIT: 'Paid monthly permit',
}

export const REQUEST_STATUS_LABELS: Record<string, string> = {
  PENDING: 'Pending',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  EXPIRED: 'Expired',
  CANCELLED: 'Cancelled',
}

export const SESSION_STATUS_LABELS: Record<string, string> = {
  ACTIVE: 'Inside',
  OVERSTAY: 'Overstay',
  COMPLETED: 'Exited',
  CANCELLED: 'Cancelled',
}

export const CHARGE_STATUS_LABELS: Record<string, string> = {
  NOT_APPLICABLE: 'No charge',
  PENDING: 'Payment pending',
  PAID: 'Paid',
  WAIVED: 'Waived',
  FAILED: 'Payment failed',
}

export const BILLING_UNIT_LABELS: Record<string, string> = {
  HOURLY: 'Hourly',
  DAILY: 'Daily',
  MONTHLY: 'Monthly (30 days)',
}

export const RATE_APPLIES_TO_LABELS: Record<string, string> = {
  VISITOR: 'Visitors',
  RESIDENT: 'Residents',
  PUBLIC: 'Public (non-residents)',
  ALL: 'Everyone',
}

export const PAYMENT_STATUS_LABELS: Record<string, string> = {
  PENDING: 'Pending',
  PAID: 'Confirmed',
  FAILED: 'Failed',
  REFUNDED: 'Refunded',
  WAIVED: 'Waived',
}

export const PAYMENT_METHOD_LABELS: Record<string, string> = {
  CASH: 'Cash',
  UPI_AT_GATE: 'UPI at gate',
  CARD_AT_GATE: 'Card at gate',
  UPI: 'UPI transfer',
  BANK_TRANSFER: 'Bank transfer',
  ONLINE: 'Online (not available)',
  WAIVER: 'Waiver',
}

export const PAYMENT_PURPOSE_LABELS: Record<string, string> = {
  SESSION: 'Parking session',
  PERMIT: 'Monthly permit',
}

export const PAYMENT_EVENT_LABELS: Record<string, string> = {
  CREATED: 'Payment recorded',
  CONFIRMED: 'Payment confirmed',
  FAILED: 'Marked as failed',
  REFUNDED: 'Refunded',
  WAIVED: 'Charge waived',
}
