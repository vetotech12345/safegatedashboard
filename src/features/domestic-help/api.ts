import { api, cleanParams } from '@/services/apiClient'
import type { Page, StatusRequest } from '@/types/api'
import type { Attendance, Staff, StaffListQuery, StaffRequest } from './types'

/** domesticstaff/controller/DomesticStaffController.java. Check-in/out is guard-only (mobile app). */
export const staffApi = {
  list: (query: StaffListQuery, signal?: AbortSignal) =>
    api.get<Page<Staff>>('/domestic-staff', { params: cleanParams(query), signal }).then((r) => r.data),
  get: (id: string, signal?: AbortSignal) => api.get<Staff>(`/domestic-staff/${id}`, { signal }).then((r) => r.data),
  create: (body: StaffRequest) => api.post<Staff>('/domestic-staff', body).then((r) => r.data),
  update: (id: string, body: StaffRequest) => api.put<Staff>(`/domestic-staff/${id}`, body).then((r) => r.data),
  updateStatus: (id: string, body: StatusRequest) =>
    api.patch<Staff>(`/domestic-staff/${id}/status`, body).then((r) => r.data),
  /** multipart part "photo" (JPEG/PNG/WebP, max 5 MB) */
  uploadPhoto: (id: string, file: File) => {
    const form = new FormData()
    form.append('photo', file)
    return api.post<Staff>(`/domestic-staff/${id}/photo`, form).then((r) => r.data)
  },
  attendance: (id: string, query: { from?: string; page?: number; size?: number }, signal?: AbortSignal) =>
    api
      .get<Page<Attendance>>(`/domestic-staff/${id}/attendance`, { params: cleanParams(query), signal })
      .then((r) => r.data),
  societyAttendance: (query: { staffId?: string; from?: string; page?: number; size?: number }, signal?: AbortSignal) =>
    api
      .get<Page<Attendance>>('/domestic-staff/attendance', { params: cleanParams(query), signal })
      .then((r) => r.data),
}
