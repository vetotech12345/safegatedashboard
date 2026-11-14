import { api } from '@/services/apiClient'
import type { CreateTowerRequest, Tower, UpdateTowerRequest, Wing } from './types'

/** flats/controller/FlatController.java — towers and wings */
export const towersApi = {
  list: (signal?: AbortSignal) => api.get<Tower[]>('/towers', { signal }).then((r) => r.data),
  create: (body: CreateTowerRequest) => api.post<Tower>('/towers', body).then((r) => r.data),
  update: (id: string, body: UpdateTowerRequest) => api.put<Tower>(`/towers/${id}`, body).then((r) => r.data),
  wings: (towerId: string, signal?: AbortSignal) =>
    api.get<Wing[]>(`/towers/${towerId}/wings`, { signal }).then((r) => r.data),
  createWing: (towerId: string, name: string) =>
    api.post<Wing>(`/towers/${towerId}/wings`, { name }).then((r) => r.data),
}
