import { api, cleanParams } from '@/services/apiClient'
import type { GatePass, GatePassPage, KidExitPass, KidPassPage, PassListQuery } from './types'

/** /api/v1/gate-passes and /api/v1/kid-exit-passes, read-only for the office (backend V16). See ./types.ts. */
export const gatePassesApi = {
  list: (query: PassListQuery, signal?: AbortSignal) => api.get<GatePassPage>('/gate-passes', { params: cleanParams(query), signal }).then((r) => r.data),
  get: (id: string, signal?: AbortSignal) => api.get<GatePass>(`/gate-passes/${id}`, { signal }).then((r) => r.data),
}

export const kidPassesApi = {
  list: (query: PassListQuery, signal?: AbortSignal) => api.get<KidPassPage>('/kid-exit-passes', { params: cleanParams(query), signal }).then((r) => r.data),
  get: (id: string, signal?: AbortSignal) => api.get<KidExitPass>(`/kid-exit-passes/${id}`, { signal }).then((r) => r.data),
}
