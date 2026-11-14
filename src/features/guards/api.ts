import { api, cleanParams } from '@/services/apiClient'
import type { Page, StatusRequest } from '@/types/api'
import type {
  AssignGateRequest,
  CreateGuardRequest,
  Gate,
  GateRequest,
  Guard,
  GuardActivityItem,
  GuardAssignment,
  GuardListQuery,
  UpdateGuardRequest,
} from './types'

/** guards/controller/GuardController.java */
export const guardsApi = {
  list: (query: GuardListQuery, signal?: AbortSignal) =>
    api.get<Page<Guard>>('/guards', { params: cleanParams(query), signal }).then((r) => r.data),
  get: (id: string, signal?: AbortSignal) => api.get<Guard>(`/guards/${id}`, { signal }).then((r) => r.data),
  create: (body: CreateGuardRequest) => api.post<Guard>('/guards', body).then((r) => r.data),
  update: (id: string, body: UpdateGuardRequest) => api.put<Guard>(`/guards/${id}`, body).then((r) => r.data),
  updateStatus: (id: string, body: StatusRequest) => api.patch<Guard>(`/guards/${id}/status`, body).then((r) => r.data),
  assign: (id: string, body: AssignGateRequest) =>
    api.post<Guard>(`/guards/${id}/assignments`, body).then((r) => r.data),
  assignments: (id: string, signal?: AbortSignal) =>
    api.get<GuardAssignment[]>(`/guards/${id}/assignments`, { signal }).then((r) => r.data),
  activity: (id: string, page: number, size: number, signal?: AbortSignal) =>
    api.get<Page<GuardActivityItem>>(`/guards/${id}/activity`, { params: { page, size }, signal }).then((r) => r.data),

  gates: (signal?: AbortSignal) => api.get<Gate[]>('/gates', { signal }).then((r) => r.data),
  createGate: (body: GateRequest) => api.post<Gate>('/gates', body).then((r) => r.data),
  updateGate: (id: string, body: GateRequest) => api.put<Gate>(`/gates/${id}`, body).then((r) => r.data),
  updateGateStatus: (id: string, body: StatusRequest) =>
    api.patch<Gate>(`/gates/${id}/status`, body).then((r) => r.data),
}
