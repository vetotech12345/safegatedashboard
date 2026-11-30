import { api, cleanParams } from '@/services/apiClient'
import type { Page } from '@/types/api'
import type {
  Amenity,
  AmenityBooking,
  AmenityListQuery,
  AmenityRequest,
  AmenitySlot,
  AmenityStatusRequest,
  BlackoutDate,
  BookingListQuery,
  RejectBookingRequest,
} from './types'

/** PROPOSED endpoints (docs/contracts/amenities.md), not in the backend yet. */
export const amenitiesApi = {
  list: (query: AmenityListQuery, signal?: AbortSignal) => api.get<Page<Amenity>>('/amenities', { params: cleanParams(query), signal }).then((r) => r.data),
  get: (id: string, signal?: AbortSignal) => api.get<Amenity>(`/amenities/${id}`, { signal }).then((r) => r.data),
  create: (body: AmenityRequest) => api.post<Amenity>('/amenities', body).then((r) => r.data),
  update: (id: string, body: AmenityRequest) => api.put<Amenity>(`/amenities/${id}`, body).then((r) => r.data),
  setStatus: (id: string, body: AmenityStatusRequest) => api.patch<Amenity>(`/amenities/${id}/status`, body).then((r) => r.data),
  remove: (id: string) => api.delete<void>(`/amenities/${id}`).then(() => undefined),
  slots: (id: string, date: string, signal?: AbortSignal) => api.get<AmenitySlot[]>(`/amenities/${id}/slots`, { params: { date }, signal }).then((r) => r.data),
  addBlackout: (id: string, body: BlackoutDate) => api.post<Amenity>(`/amenities/${id}/blackouts`, body).then((r) => r.data),
  removeBlackout: (id: string, date: string) => api.delete<Amenity>(`/amenities/${id}/blackouts/${date}`).then((r) => r.data),
}

export const bookingsApi = {
  list: (query: BookingListQuery, signal?: AbortSignal) => api.get<Page<AmenityBooking>>('/amenity-bookings', { params: cleanParams(query), signal }).then((r) => r.data),
  get: (id: string, signal?: AbortSignal) => api.get<AmenityBooking>(`/amenity-bookings/${id}`, { signal }).then((r) => r.data),
  approve: (id: string) => api.post<AmenityBooking>(`/amenity-bookings/${id}/approve`).then((r) => r.data),
  reject: (id: string, body: RejectBookingRequest) => api.post<AmenityBooking>(`/amenity-bookings/${id}/reject`, body).then((r) => r.data),
}
