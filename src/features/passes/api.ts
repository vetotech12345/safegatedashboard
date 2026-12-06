import { api, cleanParams } from '@/services/apiClient'
import type { GatePass, GatePassPage, KidExitPass, KidPassPage, PassListQuery } from './types'

/** PROPOSED endpoints (not in the backend yet), read-only for admins. See ./types.ts. */
export const gatePassesApi = {
  list: (query: PassListQuery, signal?: AbortSignal) => api.get<GatePassPage>('/gate-passes', { params: cleanParams(query), signal }).then((r) => r.data),
  get: (id: string, signal?: AbortSignal) => api.get<GatePass>(`/gate-passes/${id}`, { signal }).then((r) => r.data),
}

export const kidPassesApi = {
  list: (query: PassListQuery, signal?: AbortSignal) => api.get<KidPassPage>('/kid-exit-passes', { params: cleanParams(query), signal }).then((r) => r.data),
  get: (id: string, signal?: AbortSignal) => api.get<KidExitPass>(`/kid-exit-passes/${id}`, { signal }).then((r) => r.data),
}
