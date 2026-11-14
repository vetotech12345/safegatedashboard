import { api, cleanParams } from '@/services/apiClient'
import type { Page } from '@/types/api'
import type { Visitor, VisitorListQuery, VisitorScope } from './types'

/**
 * visitors/controller/VisitorController.java — read-only for admins.
 * Approve/reject is RESIDENT-only and entry/exit is GUARD-only in the backend; the dashboard
 * deliberately has no way to bypass the resident approval workflow.
 */
export const visitorsApi = {
  list: (query: VisitorListQuery, signal?: AbortSignal) =>
    api.get<Page<Visitor>>('/visitors', { params: cleanParams(query), signal }).then((r) => r.data),
  get: (id: string, signal?: AbortSignal) => api.get<Visitor>(`/visitors/${id}`, { signal }).then((r) => r.data),
  invitations: (query: { scope?: VisitorScope; page?: number; size?: number }, signal?: AbortSignal) =>
    api.get<Page<Visitor>>('/visitor-invitations', { params: cleanParams(query), signal }).then((r) => r.data),
}
