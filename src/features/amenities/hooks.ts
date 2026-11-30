import { keepPreviousData, skipToken, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useSocietyStore } from '@/store/societyStore'
import { amenitiesApi, bookingsApi } from './api'
import type { AmenityListQuery, AmenityRequest, AmenityStatusRequest, BlackoutDate, BookingListQuery, RejectBookingRequest } from './types'

export const amenityKeys = {
  all: ['amenities'] as const,
  list: (societyId: string | null, q: AmenityListQuery) => ['amenities', societyId, 'list', q] as const,
  detail: (societyId: string | null, id: string) => ['amenities', societyId, 'detail', id] as const,
  slots: (societyId: string | null, id: string, date: string) => ['amenities', societyId, 'slots', id, date] as const,
  bookings: (societyId: string | null, q: BookingListQuery) => ['amenities', societyId, 'bookings', q] as const,
}

const useSocietyId = () => useSocietyStore((s) => s.societyId)

export function useAmenities(query: AmenityListQuery) {
  const societyId = useSocietyId()
  return useQuery({
    queryKey: amenityKeys.list(societyId, query),
    queryFn: ({ signal }) => amenitiesApi.list(query, signal),
    placeholderData: keepPreviousData,
    enabled: !!societyId,
  })
}

export function useAmenity(id: string | undefined) {
  const societyId = useSocietyId()
  return useQuery({
    queryKey: amenityKeys.detail(societyId, id ?? ''),
    // skipToken: no request (and no non-null assertion) until there is an id.
    queryFn: id ? ({ signal }) => amenitiesApi.get(id, signal) : skipToken,
    enabled: !!societyId,
  })
}

export function useAmenitySlots(id: string | undefined, date: string) {
  const societyId = useSocietyId()
  return useQuery({
    queryKey: amenityKeys.slots(societyId, id ?? '', date),
    queryFn: id && date ? ({ signal }) => amenitiesApi.slots(id, date, signal) : skipToken,
    enabled: !!societyId,
  })
}

export function useBookings(query: BookingListQuery) {
  const societyId = useSocietyId()
  return useQuery({
    queryKey: amenityKeys.bookings(societyId, query),
    queryFn: ({ signal }) => bookingsApi.list(query, signal),
    placeholderData: keepPreviousData,
    enabled: !!societyId,
  })
}

/** Every amenity mutation can change counts, slots and bookings, so all amenity data is refetched. */
function useAmenityMutation<TVars, TResult>(fn: (vars: TVars) => Promise<TResult>) {
  const qc = useQueryClient()
  return useMutation({ mutationFn: fn, onSuccess: () => qc.invalidateQueries({ queryKey: amenityKeys.all }) })
}

export const useCreateAmenity = () => useAmenityMutation((body: AmenityRequest) => amenitiesApi.create(body))
export const useUpdateAmenity = () => useAmenityMutation(({ id, body }: { id: string; body: AmenityRequest }) => amenitiesApi.update(id, body))
export const useSetAmenityStatus = () => useAmenityMutation(({ id, body }: { id: string; body: AmenityStatusRequest }) => amenitiesApi.setStatus(id, body))
export const useDeleteAmenity = () => useAmenityMutation((id: string) => amenitiesApi.remove(id))
export const useAddBlackout = () => useAmenityMutation(({ id, body }: { id: string; body: BlackoutDate }) => amenitiesApi.addBlackout(id, body))
export const useRemoveBlackout = () => useAmenityMutation(({ id, date }: { id: string; date: string }) => amenitiesApi.removeBlackout(id, date))
export const useApproveBooking = () => useAmenityMutation((id: string) => bookingsApi.approve(id))
export const useRejectBooking = () => useAmenityMutation(({ id, body }: { id: string; body: RejectBookingRequest }) => bookingsApi.reject(id, body))
