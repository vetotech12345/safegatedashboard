import { api, cleanParams } from '@/services/apiClient'
import type { CancelEventRequest, EventListQuery, EventPage, Poll, PollListQuery, PollPage, SocietyEvent } from './types'

/** /api/v1/polls and /api/v1/events, office side (backend V16). See ./types.ts. */
export const pollsApi = {
  list: (query: PollListQuery, signal?: AbortSignal) => api.get<PollPage>('/polls', { params: cleanParams(query), signal }).then((r) => r.data),
  get: (id: string, signal?: AbortSignal) => api.get<Poll>(`/polls/${id}`, { signal }).then((r) => r.data),
  close: (id: string) => api.post<Poll>(`/polls/${id}/close`).then((r) => r.data),
}

export const eventsApi = {
  list: (query: EventListQuery, signal?: AbortSignal) => api.get<EventPage>('/events', { params: cleanParams(query), signal }).then((r) => r.data),
  get: (id: string, signal?: AbortSignal) => api.get<SocietyEvent>(`/events/${id}`, { signal }).then((r) => r.data),
  cancel: (id: string, body: CancelEventRequest) => api.post<SocietyEvent>(`/events/${id}/cancel`, body).then((r) => r.data),
}
