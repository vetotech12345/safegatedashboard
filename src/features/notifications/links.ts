import type { AppNotification } from './api'

/**
 * The backend sends "New resident request" to society admins without a referenceType/referenceId
 * (ResidentService and FlatRequestService). Its RESIDENCE type routes the mobile app to "My homes",
 * so it cannot be used here; the title is the only marker.
 */
const RESIDENT_REQUEST_TITLE = 'New resident request'

/** Where a notification leads in the dashboard (based on the backend's referenceType). */
export function notificationLink(n: Pick<AppNotification, 'referenceType' | 'referenceId' | 'title'>): string | null {
  if (!n.referenceType && n.title === RESIDENT_REQUEST_TITLE) return '/society/residents/pending'
  if (!n.referenceId) return null
  switch (n.referenceType) {
    case 'VISITOR':
      return `/society/visitors/${n.referenceId}`
    case 'DELIVERY':
      return `/society/deliveries/${n.referenceId}`
    case 'STAFF':
      return `/society/domestic-help/${n.referenceId}`
    case 'COMPLAINT':
      return `/society/complaints/${n.referenceId}`
    case 'NOTICE':
      return `/society/notices/${n.referenceId}`
    // PARKING_UPDATE notifications (V9)
    case 'VEHICLE':
      return `/society/parking/vehicles/${n.referenceId}`
    case 'PARKING_REQUEST':
      return `/society/parking/requests/${n.referenceId}`
    case 'PARKING_SESSION':
      return `/society/parking/sessions/${n.referenceId}`
    case 'PARKING_PAYMENT':
      return `/society/parking/payments/${n.referenceId}`
    // Allocations and permits have no detail page; their lists are the closest record view.
    case 'PARKING_ALLOCATION':
      return '/society/parking/allocations'
    case 'PARKING_PERMIT':
      return '/society/parking/permits'
    // Proposed SOS contract: the monitor lists every open alert.
    case 'EMERGENCY_ALERT':
      return '/society/sos'
    case 'POLL':
    case 'EVENT':
      return '/society/community'
    case 'AMENITY_BOOKING':
      return '/society/amenities/bookings'
    case 'MAINTENANCE_BILL':
      return '/society/billing'
    default:
      return null
  }
}
