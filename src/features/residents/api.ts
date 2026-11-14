import { api, cleanParams } from '@/services/apiClient'
import type { Page } from '@/types/api'
import type {
  CreateResidentRequest,
  EndResidencyRequest,
  Resident,
  ResidentListQuery,
  TransferRequest,
  UpdateResidentRequest,
} from './types'

/** residents/controller/ResidentController.java */
export const residentsApi = {
  list: (query: ResidentListQuery, signal?: AbortSignal) =>
    api.get<Page<Resident>>('/residents', { params: cleanParams(query), signal }).then((r) => r.data),
  get: (id: string, signal?: AbortSignal) => api.get<Resident>(`/residents/${id}`, { signal }).then((r) => r.data),
  create: (body: CreateResidentRequest) => api.post<Resident>('/residents', body).then((r) => r.data),
  update: (id: string, body: UpdateResidentRequest) => api.put<Resident>(`/residents/${id}`, body).then((r) => r.data),
  approve: (id: string) => api.post<Resident>(`/residents/${id}/approve`).then((r) => r.data),
  reject: (id: string, reason?: string) =>
    api.post<Resident>(`/residents/${id}/reject`, { reason: reason || null }).then((r) => r.data),
  end: (id: string, body: EndResidencyRequest) => api.post<Resident>(`/residents/${id}/end`, body).then((r) => r.data),
  transfer: (id: string, body: TransferRequest) =>
    api.post<Resident>(`/residents/${id}/transfer`, body).then((r) => r.data),
}
