import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useSocietyStore } from '@/store/societyStore'
import { towersApi } from './api'
import type { CreateTowerRequest, UpdateTowerRequest } from './types'

export const towerKeys = {
  all: ['towers'] as const,
  list: (societyId: string | null) => ['towers', societyId] as const,
}

export function useTowers() {
  const societyId = useSocietyStore((s) => s.societyId)
  return useQuery({
    queryKey: towerKeys.list(societyId),
    queryFn: ({ signal }) => towersApi.list(signal),
    enabled: !!societyId,
  })
}

function useInvalidateStructure() {
  const qc = useQueryClient()
  return () => {
    qc.invalidateQueries({ queryKey: towerKeys.all })
    qc.invalidateQueries({ queryKey: ['flats'] })
    qc.invalidateQueries({ queryKey: ['dashboard'] })
  }
}

export function useCreateTower() {
  const invalidate = useInvalidateStructure()
  return useMutation({ mutationFn: (body: CreateTowerRequest) => towersApi.create(body), onSuccess: invalidate })
}

export function useUpdateTower() {
  const invalidate = useInvalidateStructure()
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: UpdateTowerRequest }) => towersApi.update(id, body),
    onSuccess: invalidate,
  })
}

export function useCreateWing() {
  const invalidate = useInvalidateStructure()
  return useMutation({
    mutationFn: ({ towerId, name }: { towerId: string; name: string }) => towersApi.createWing(towerId, name),
    onSuccess: invalidate,
  })
}
