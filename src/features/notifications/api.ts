import type { NotificationPreferences } from '@/features/auth/types'
import { api } from '@/services/apiClient'
import type { Instant, Page, UUID } from '@/types/api'

/** notifications/entity/Notification.ReferenceType (V9 adds the parking values). */
export type NotificationReferenceType =
  | 'VISITOR'
  | 'DELIVERY'
  | 'STAFF'
  | 'COMPLAINT'
  | 'NOTICE'
  | 'VEHICLE'
  | 'PARKING_REQUEST'
  | 'PARKING_ALLOCATION'
  | 'PARKING_PERMIT'
  | 'PARKING_SESSION'
  | 'PARKING_PAYMENT'
  /** Proposed (SOS contract, not in the backend yet). */
  | 'EMERGENCY_ALERT'
  | 'POLL'
  | 'EVENT'
  | 'AMENITY_BOOKING'
  | 'MAINTENANCE_BILL'

/** notifications/dto/NotificationResponse */
export interface AppNotification {
  id: UUID
  type: string
  title: string
  body: string
  createdAt: Instant
  read: boolean
  referenceId: UUID | null
  referenceType: NotificationReferenceType | null
}

/** notifications/controller/NotificationController.java (any signed-in user; not society-scoped). */
export const notificationsApi = {
  list: (page: number, size: number, signal?: AbortSignal) =>
    api.get<Page<AppNotification>>('/notifications', { params: { page, size }, signal }).then((r) => r.data),
  unreadCount: (signal?: AbortSignal) =>
    api.get<{ count: number }>('/notifications/unread-count', { signal }).then((r) => r.data.count),
  markRead: (id: string) => api.post<void>(`/notifications/${id}/read`).then(() => undefined),
  markAllRead: () => api.post<void>('/notifications/read-all').then(() => undefined),
  preferences: (signal?: AbortSignal) =>
    api.get<NotificationPreferences>('/users/me/notification-preferences', { signal }).then((r) => r.data),
  updatePreferences: (prefs: NotificationPreferences) =>
    api.put<NotificationPreferences>('/users/me/notification-preferences', prefs).then((r) => r.data),
}
