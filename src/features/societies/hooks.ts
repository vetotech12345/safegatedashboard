import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useSocietyStore } from '@/store/societyStore'
import { societiesApi } from './api'
import type {
  AddSocietyAdminRequest,
  CreateSocietyRequest,
  SocietyListQuery,
  SocietySettings,
  UpdateSocietyRequest,
  UpdateSocietyStatusRequest,
} from './types'

export const societyKeys = {
  all: ['societies'] as const,
  list: (q: SocietyListQuery) => ['societies', 'list', q] as const,
  detail: (id: string) => ['societies', 'detail', id] as const,
  settings: (id: string) => ['societies', 'settings', id] as const,
  admins: (id: string) => ['societies', 'admins', id] as const,
  platformStats: ['platform', 'stats'] as const,
  platformSettings: ['platform', 'settings'] as const,
  lookups: (societyId: string | null) => ['lookups', societyId] as const,
}

export function useSocieties(query: SocietyListQuery, enabled = true) {
  return useQuery({
    queryKey: societyKeys.list(query),
    queryFn: ({ signal }) => societiesApi.list(query, signal),
    placeholderData: keepPreviousData,
    enabled,
  })
}

export function useSociety(id: string | null | undefined) {
  return useQuery({
    queryKey: societyKeys.detail(id ?? ''),
    queryFn: ({ signal }) => societiesApi.get(id!, signal),
    enabled: !!id,
  })
}

export function useSocietySettings(id: string | null | undefined) {
  return useQuery({
    queryKey: societyKeys.settings(id ?? ''),
    queryFn: ({ signal }) => societiesApi.getSettings(id!, signal),
    enabled: !!id,
  })
}

export function useSocietyAdmins(id: string | null | undefined) {
  return useQuery({
    queryKey: societyKeys.admins(id ?? ''),
    queryFn: ({ signal }) => societiesApi.listAdmins(id!, signal),
    enabled: !!id,
  })
}

export function usePlatformStats(enabled = true) {
  return useQuery({
    queryKey: societyKeys.platformStats,
    queryFn: ({ signal }) => societiesApi.platformStats(signal),
    enabled,
  })
}

export function usePlatformSettings() {
  return useQuery({ queryKey: societyKeys.platformSettings, queryFn: ({ signal }) => societiesApi.platformSettings(signal) })
}

/** Lookups depend on the society (delivery approval rules), so the key includes it. */
export function useLookups() {
  const societyId = useSocietyStore((s) => s.societyId)
  return useQuery({
    queryKey: societyKeys.lookups(societyId),
    queryFn: ({ signal }) => societiesApi.lookups(signal),
    staleTime: 10 * 60_000,
  })
}

export function useCreateSociety() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: CreateSocietyRequest) => societiesApi.create(body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: societyKeys.all })
      qc.invalidateQueries({ queryKey: societyKeys.platformStats })
    },
  })
}

export function useUpdateSociety(id: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: UpdateSocietyRequest) => societiesApi.update(id, body),
    onSuccess: (society) => {
      qc.setQueryData(societyKeys.detail(id), society)
      qc.invalidateQueries({ queryKey: societyKeys.all })
    },
  })
}

export function useUpdateSocietyStatus(id: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: UpdateSocietyStatusRequest) => societiesApi.updateStatus(id, body),
    onSuccess: (society) => {
      qc.setQueryData(societyKeys.detail(id), society)
      qc.invalidateQueries({ queryKey: societyKeys.all })
      qc.invalidateQueries({ queryKey: societyKeys.platformStats })
    },
  })
}

export function useUpdateSocietySettings(id: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: SocietySettings) => societiesApi.updateSettings(id, body),
    onSuccess: (settings) => {
      qc.setQueryData(societyKeys.settings(id), settings)
      qc.invalidateQueries({ queryKey: ['lookups'] })
    },
  })
}

export function useAddSocietyAdmin(id: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: AddSocietyAdminRequest) => societiesApi.addAdmin(id, body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: societyKeys.admins(id) })
      qc.invalidateQueries({ queryKey: societyKeys.platformStats })
    },
  })
}

export function useRemoveSocietyAdmin(id: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (userId: string) => societiesApi.removeAdmin(id, userId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: societyKeys.admins(id) })
      qc.invalidateQueries({ queryKey: societyKeys.platformStats })
    },
  })
}

export function useUpdatePlatformSettings() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (values: Record<string, string>) => societiesApi.updatePlatformSettings(values),
    onSuccess: (data) => qc.setQueryData(societyKeys.platformSettings, data),
  })
}

export function useUpdateUserStatus() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (v: { userId: string; status: 'ACTIVE' | 'INACTIVE'; reason?: string }) =>
      societiesApi.updateUserStatus(v.userId, v.status, v.reason),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['societies', 'admins'] })
      qc.invalidateQueries({ queryKey: ['residents'] })
    },
  })
}
