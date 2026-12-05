import { api, cleanParams } from '@/services/apiClient'
import type { Page, UserRef } from '@/types/api'
import type {
  CommentRequest,
  Complaint,
  ComplaintComment,
  ComplaintListQuery,
  ComplaintStatusRequest,
  UpdateComplaintRequest,
} from './types'

/** complaints/controller/ComplaintController.java */
export const complaintsApi = {
  list: (query: ComplaintListQuery, signal?: AbortSignal) =>
    api.get<Page<Complaint>>('/complaints', { params: cleanParams(query), signal }).then((r) => r.data),
  get: (id: string, signal?: AbortSignal) => api.get<Complaint>(`/complaints/${id}`, { signal }).then((r) => r.data),
  /** Staff a complaint can be assigned to (they hold COMPLAINT_EDIT); needs COMPLAINT_ASSIGN. */
  assignees: (signal?: AbortSignal) => api.get<UserRef[]>('/complaints/assignees', { signal }).then((r) => r.data),
  update: (id: string, body: UpdateComplaintRequest) =>
    api.put<Complaint>(`/complaints/${id}`, body).then((r) => r.data),
  changeStatus: (id: string, body: ComplaintStatusRequest) =>
    api.patch<Complaint>(`/complaints/${id}/status`, body).then((r) => r.data),
  comment: (id: string, body: CommentRequest) =>
    api.post<ComplaintComment>(`/complaints/${id}/comments`, body).then((r) => r.data),
}
