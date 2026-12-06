import { api, cleanParams } from '@/services/apiClient'
import type { Page } from '@/types/api'
import type { EmergencyAlert, EmergencyAlertListQuery, ResolveAlertRequest } from './types'

/** PROPOSED endpoints (not in the backend yet): /api/v1/emergency-alerts, see ./types.ts. */
export const sosApi = {
  list: (query: EmergencyAlertListQuery, signal?: AbortSignal) =>
    api.get<Page<EmergencyAlert>>('/emergency-alerts', { params: cleanParams(query), signal }).then((r) => r.data),
  get: (id: string, signal?: AbortSignal) => api.get<EmergencyAlert>(`/emergency-alerts/${id}`, { signal }).then((r) => r.data),
  acknowledge: (id: string) => api.post<EmergencyAlert>(`/emergency-alerts/${id}/acknowledge`).then((r) => r.data),
  resolve: (id: string, body: ResolveAlertRequest) => api.post<EmergencyAlert>(`/emergency-alerts/${id}/resolve`, body).then((r) => r.data),
}
