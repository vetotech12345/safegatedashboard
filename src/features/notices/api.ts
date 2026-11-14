import { api, cleanParams } from '@/services/apiClient'
import type { Page } from '@/types/api'
import type { Notice, NoticeListQuery, NoticeRequest } from './types'

/** notices/controller/NoticeController.java */
export const noticesApi = {
  list: (query: NoticeListQuery, signal?: AbortSignal) =>
    api.get<Page<Notice>>('/notices', { params: cleanParams(query), signal }).then((r) => r.data),
  get: (id: string, signal?: AbortSignal) => api.get<Notice>(`/notices/${id}`, { signal }).then((r) => r.data),
  create: (body: NoticeRequest) => api.post<Notice>('/notices', body).then((r) => r.data),
  update: (id: string, body: NoticeRequest) => api.put<Notice>(`/notices/${id}`, body).then((r) => r.data),
  publish: (id: string) => api.post<Notice>(`/notices/${id}/publish`).then((r) => r.data),
  remove: (id: string) => api.delete<void>(`/notices/${id}`).then(() => undefined),
  /** multipart part "file" (PDF or image) + optional "name" param */
  attach: (id: string, file: File, name?: string) => {
    const form = new FormData()
    form.append('file', file)
    return api
      .post<Notice>(`/notices/${id}/attachments`, form, { params: cleanParams({ name }) })
      .then((r) => r.data)
  },
}
