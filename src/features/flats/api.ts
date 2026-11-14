import { api, cleanParams } from '@/services/apiClient'
import type { FlatRef, Page, StatusRequest } from '@/types/api'
import type {
  BulkCreateFlatsRequest,
  BulkCreateFlatsResponse,
  CreateFlatRequest,
  Flat,
  FlatListQuery,
  OccupancyRecord,
  UpdateFlatRequest,
} from './types'

/** flats/controller/FlatController.java — flats */
export const flatsApi = {
  list: (query: FlatListQuery, signal?: AbortSignal) =>
    api.get<Page<Flat>>('/flats', { params: cleanParams(query), signal }).then((r) => r.data),
  get: (id: string, signal?: AbortSignal) => api.get<Flat>(`/flats/${id}`, { signal }).then((r) => r.data),
  create: (body: CreateFlatRequest) => api.post<Flat>('/flats', body).then((r) => r.data),
  update: (id: string, body: UpdateFlatRequest) => api.put<Flat>(`/flats/${id}`, body).then((r) => r.data),
  updateStatus: (id: string, body: StatusRequest) => api.patch<Flat>(`/flats/${id}/status`, body).then((r) => r.data),
  bulkCreate: (body: BulkCreateFlatsRequest) =>
    api.post<BulkCreateFlatsResponse>('/flats/bulk', body).then((r) => r.data),
  occupancyHistory: (id: string, signal?: AbortSignal) =>
    api.get<OccupancyRecord[]>(`/flats/${id}/occupancy-history`, { signal }).then((r) => r.data),
  /** Active flats of the current society (plain array) — used by flat pickers. */
  societyFlats: (signal?: AbortSignal) => api.get<FlatRef[]>('/society/flats', { signal }).then((r) => r.data),
}
