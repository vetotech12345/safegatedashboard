import { api, cleanParams } from '@/services/apiClient'
import type { Page } from '@/types/api'
import type { CurrentUser } from '@/features/auth/types'
import type {
  AddSocietyAdminRequest,
  CreateSocietyRequest,
  Lookups,
  PlatformSetting,
  PlatformStats,
  Society,
  SocietyListQuery,
  SocietyMember,
  SocietySettings,
  UpdateSocietyRequest,
  UpdateSocietyStatusRequest,
} from './types'

/** society/controller/SocietyController.java, PlatformController.java, LookupController.java */
export const societiesApi = {
  list: (query: SocietyListQuery, signal?: AbortSignal) =>
    api.get<Page<Society>>('/societies', { params: cleanParams(query), signal }).then((r) => r.data),
  get: (id: string, signal?: AbortSignal) => api.get<Society>(`/societies/${id}`, { signal }).then((r) => r.data),
  create: (body: CreateSocietyRequest) => api.post<Society>('/societies', body).then((r) => r.data),
  update: (id: string, body: UpdateSocietyRequest) => api.put<Society>(`/societies/${id}`, body).then((r) => r.data),
  updateStatus: (id: string, body: UpdateSocietyStatusRequest) =>
    api.patch<Society>(`/societies/${id}/status`, body).then((r) => r.data),

  getSettings: (id: string, signal?: AbortSignal) =>
    api.get<SocietySettings>(`/societies/${id}/settings`, { signal }).then((r) => r.data),
  updateSettings: (id: string, body: SocietySettings) =>
    api.put<SocietySettings>(`/societies/${id}/settings`, body).then((r) => r.data),

  listAdmins: (id: string, signal?: AbortSignal) =>
    api.get<SocietyMember[]>(`/societies/${id}/admins`, { signal }).then((r) => r.data),
  addAdmin: (id: string, body: AddSocietyAdminRequest) =>
    api.post<SocietyMember>(`/societies/${id}/admins`, body).then((r) => r.data),
  removeAdmin: (id: string, userId: string) => api.delete<void>(`/societies/${id}/admins/${userId}`).then(() => undefined),

  platformStats: (signal?: AbortSignal) => api.get<PlatformStats>('/platform/stats', { signal }).then((r) => r.data),
  platformSettings: (signal?: AbortSignal) =>
    api.get<PlatformSetting[]>('/platform/settings', { signal }).then((r) => r.data),
  updatePlatformSettings: (values: Record<string, string>) =>
    api.put<PlatformSetting[]>('/platform/settings', values).then((r) => r.data),
  /** Super admin only: PATCH /users/{id}/status. Deactivation ends all of the user's sessions. */
  updateUserStatus: (userId: string, status: 'ACTIVE' | 'INACTIVE', reason?: string) =>
    api.patch<CurrentUser>(`/users/${userId}/status`, { status, reason: reason || null }).then((r) => r.data),

  lookups: (signal?: AbortSignal) => api.get<Lookups>('/config/lookups', { signal }).then((r) => r.data),
}
