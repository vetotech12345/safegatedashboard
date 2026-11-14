import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useSocietyStore } from '@/store/societyStore'
import { residentsApi } from './api'
import type {
  CreateResidentRequest,
  Resident,
  EndResidencyRequest,
  ResidentListQuery,
  TransferRequest,
  UpdateResidentRequest,
} from './types'

export const residentKeys = {
  all: ['residents'] as const,
  list: (societyId: string | null, q: ResidentListQuery) => ['residents', societyId, 'list', q] as const,
  detail: (societyId: string | null, id: string) => ['residents', societyId, 'detail', id] as const,
}

export function useResidents(query: ResidentListQuery, options: { enabled?: boolean } = {}) {
  const societyId = useSocietyStore((s) => s.societyId)
  return useQuery({
    queryKey: residentKeys.list(societyId, query),
    queryFn: ({ signal }) => residentsApi.list(query, signal),
    placeholderData: keepPreviousData,
    enabled: !!societyId && options.enabled !== false,
  })
}

/**
 * Occupancy for lists: GET /flats does not return occupants, so active residents are loaded once
 * (100 per page, up to 20 pages) and grouped by flat. `complete` is false if the society is larger.
 */
export function useOccupancyIndex() {
  const societyId = useSocietyStore((s) => s.societyId)
  return useQuery({
    queryKey: [...residentKeys.all, societyId, 'occupancy-index'],
    enabled: !!societyId,
    staleTime: 60_000,
    queryFn: async ({ signal }) => {
      const byFlat = new Map<string, Resident[]>()
      let complete = true
      for (let page = 0; ; page++) {
        const result = await residentsApi.list({ status: 'ACTIVE', size: 100, page }, signal)
        for (const r of result.content) byFlat.set(r.flat.id, [...(byFlat.get(r.flat.id) ?? []), r])
        if (result.last) break
        if (page >= 19) {
          complete = false
          break
        }
      }
      return { byFlat, complete }
    },
  })
}

export function useResident(id: string | undefined) {
  const societyId = useSocietyStore((s) => s.societyId)
  return useQuery({
    queryKey: residentKeys.detail(societyId, id ?? ''),
    queryFn: ({ signal }) => residentsApi.get(id!, signal),
    enabled: !!id && !!societyId,
  })
}

function useInvalidateResidents() {
  const qc = useQueryClient()
  return () => {
    qc.invalidateQueries({ queryKey: residentKeys.all })
    qc.invalidateQueries({ queryKey: ['flats'] })
    qc.invalidateQueries({ queryKey: ['dashboard'] })
  }
}

export function useCreateResident() {
  const invalidate = useInvalidateResidents()
  return useMutation({ mutationFn: (body: CreateResidentRequest) => residentsApi.create(body), onSuccess: invalidate })
}

export function useUpdateResident() {
  const invalidate = useInvalidateResidents()
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: UpdateResidentRequest }) => residentsApi.update(id, body),
    onSuccess: invalidate,
  })
}

export function useApproveResident() {
  const invalidate = useInvalidateResidents()
  return useMutation({ mutationFn: (id: string) => residentsApi.approve(id), onSuccess: invalidate })
}

export function useRejectResident() {
  const invalidate = useInvalidateResidents()
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason?: string }) => residentsApi.reject(id, reason),
    onSuccess: invalidate,
  })
}

export function useEndResidency() {
  const invalidate = useInvalidateResidents()
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: EndResidencyRequest }) => residentsApi.end(id, body),
    onSuccess: invalidate,
  })
}

export function useTransferResident() {
  const invalidate = useInvalidateResidents()
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: TransferRequest }) => residentsApi.transfer(id, body),
    onSuccess: invalidate,
  })
}
