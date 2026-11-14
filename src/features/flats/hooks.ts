import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useSocietyStore } from '@/store/societyStore'
import type { StatusRequest } from '@/types/api'
import { flatsApi } from './api'
import type { BulkCreateFlatsRequest, CreateFlatRequest, FlatListQuery, UpdateFlatRequest } from './types'

export const flatKeys = {
  all: ['flats'] as const,
  list: (societyId: string | null, q: FlatListQuery) => ['flats', societyId, 'list', q] as const,
  detail: (societyId: string | null, id: string) => ['flats', societyId, 'detail', id] as const,
  history: (societyId: string | null, id: string) => ['flats', societyId, 'history', id] as const,
  picker: (societyId: string | null) => ['flats', societyId, 'picker'] as const,
}

export function useFlats(query: FlatListQuery) {
  const societyId = useSocietyStore((s) => s.societyId)
  return useQuery({
    queryKey: flatKeys.list(societyId, query),
    queryFn: ({ signal }) => flatsApi.list(query, signal),
    placeholderData: keepPreviousData,
    enabled: !!societyId,
  })
}

export function useFlat(id: string | undefined) {
  const societyId = useSocietyStore((s) => s.societyId)
  return useQuery({
    queryKey: flatKeys.detail(societyId, id ?? ''),
    queryFn: ({ signal }) => flatsApi.get(id!, signal),
    enabled: !!id && !!societyId,
  })
}

export function useFlatHistory(id: string | undefined) {
  const societyId = useSocietyStore((s) => s.societyId)
  return useQuery({
    queryKey: flatKeys.history(societyId, id ?? ''),
    queryFn: ({ signal }) => flatsApi.occupancyHistory(id!, signal),
    enabled: !!id && !!societyId,
  })
}

export function useSocietyFlats() {
  const societyId = useSocietyStore((s) => s.societyId)
  return useQuery({
    queryKey: flatKeys.picker(societyId),
    queryFn: ({ signal }) => flatsApi.societyFlats(signal),
    enabled: !!societyId,
    staleTime: 5 * 60_000,
  })
}

function useInvalidateFlats() {
  const qc = useQueryClient()
  return () => {
    qc.invalidateQueries({ queryKey: flatKeys.all })
    qc.invalidateQueries({ queryKey: ['dashboard'] })
  }
}

export function useCreateFlat() {
  const invalidate = useInvalidateFlats()
  return useMutation({ mutationFn: (body: CreateFlatRequest) => flatsApi.create(body), onSuccess: invalidate })
}

export function useUpdateFlat() {
  const invalidate = useInvalidateFlats()
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: UpdateFlatRequest }) => flatsApi.update(id, body),
    onSuccess: invalidate,
  })
}

export function useUpdateFlatStatus() {
  const invalidate = useInvalidateFlats()
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: StatusRequest }) => flatsApi.updateStatus(id, body),
    onSuccess: invalidate,
  })
}

export function useBulkCreateFlats() {
  const invalidate = useInvalidateFlats()
  return useMutation({ mutationFn: (body: BulkCreateFlatsRequest) => flatsApi.bulkCreate(body), onSuccess: invalidate })
}
