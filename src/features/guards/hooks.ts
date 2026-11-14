import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useSocietyStore } from '@/store/societyStore'
import type { StatusRequest } from '@/types/api'
import { guardsApi } from './api'
import type { AssignGateRequest, CreateGuardRequest, GateRequest, GuardListQuery, UpdateGuardRequest } from './types'

export const guardKeys = {
  all: ['guards'] as const,
  list: (societyId: string | null, q: GuardListQuery) => ['guards', societyId, 'list', q] as const,
  detail: (societyId: string | null, id: string) => ['guards', societyId, 'detail', id] as const,
  assignments: (societyId: string | null, id: string) => ['guards', societyId, 'assignments', id] as const,
  activity: (societyId: string | null, id: string, page: number, size: number) =>
    ['guards', societyId, 'activity', id, page, size] as const,
  gates: (societyId: string | null) => ['gates', societyId] as const,
}

export function useGuards(query: GuardListQuery) {
  const societyId = useSocietyStore((s) => s.societyId)
  return useQuery({
    queryKey: guardKeys.list(societyId, query),
    queryFn: ({ signal }) => guardsApi.list(query, signal),
    placeholderData: keepPreviousData,
    enabled: !!societyId,
  })
}

export function useGuard(id: string | undefined) {
  const societyId = useSocietyStore((s) => s.societyId)
  return useQuery({
    queryKey: guardKeys.detail(societyId, id ?? ''),
    queryFn: ({ signal }) => guardsApi.get(id!, signal),
    enabled: !!id && !!societyId,
  })
}

export function useGuardAssignments(id: string | undefined) {
  const societyId = useSocietyStore((s) => s.societyId)
  return useQuery({
    queryKey: guardKeys.assignments(societyId, id ?? ''),
    queryFn: ({ signal }) => guardsApi.assignments(id!, signal),
    enabled: !!id && !!societyId,
  })
}

export function useGuardActivity(id: string | undefined, page: number, size = 20) {
  const societyId = useSocietyStore((s) => s.societyId)
  return useQuery({
    queryKey: guardKeys.activity(societyId, id ?? '', page, size),
    queryFn: ({ signal }) => guardsApi.activity(id!, page, size, signal),
    enabled: !!id && !!societyId,
    placeholderData: keepPreviousData,
  })
}

export function useGates() {
  const societyId = useSocietyStore((s) => s.societyId)
  return useQuery({
    queryKey: guardKeys.gates(societyId),
    queryFn: ({ signal }) => guardsApi.gates(signal),
    enabled: !!societyId,
  })
}

function useInvalidateGuards() {
  const qc = useQueryClient()
  return () => {
    qc.invalidateQueries({ queryKey: guardKeys.all })
    qc.invalidateQueries({ queryKey: ['dashboard'] })
  }
}

export function useCreateGuard() {
  const invalidate = useInvalidateGuards()
  return useMutation({ mutationFn: (body: CreateGuardRequest) => guardsApi.create(body), onSuccess: invalidate })
}

export function useUpdateGuard() {
  const invalidate = useInvalidateGuards()
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: UpdateGuardRequest }) => guardsApi.update(id, body),
    onSuccess: invalidate,
  })
}

export function useUpdateGuardStatus() {
  const invalidate = useInvalidateGuards()
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: StatusRequest }) => guardsApi.updateStatus(id, body),
    onSuccess: invalidate,
  })
}

export function useAssignGate() {
  const invalidate = useInvalidateGuards()
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: AssignGateRequest }) => guardsApi.assign(id, body),
    onSuccess: invalidate,
  })
}

function useInvalidateGates() {
  const qc = useQueryClient()
  return () => {
    qc.invalidateQueries({ queryKey: ['gates'] })
    qc.invalidateQueries({ queryKey: guardKeys.all })
  }
}

export function useCreateGate() {
  const invalidate = useInvalidateGates()
  return useMutation({ mutationFn: (body: GateRequest) => guardsApi.createGate(body), onSuccess: invalidate })
}

export function useUpdateGate() {
  const invalidate = useInvalidateGates()
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: GateRequest }) => guardsApi.updateGate(id, body),
    onSuccess: invalidate,
  })
}

export function useUpdateGateStatus() {
  const invalidate = useInvalidateGates()
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: StatusRequest }) => guardsApi.updateGateStatus(id, body),
    onSuccess: invalidate,
  })
}
