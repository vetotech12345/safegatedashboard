import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useSocietyStore } from '@/store/societyStore'
import type { StatusRequest } from '@/types/api'
import { staffApi } from './api'
import type { StaffListQuery, StaffRequest } from './types'

export const staffKeys = {
  all: ['staff'] as const,
  list: (societyId: string | null, q: StaffListQuery) => ['staff', societyId, 'list', q] as const,
  detail: (societyId: string | null, id: string) => ['staff', societyId, 'detail', id] as const,
  attendance: (societyId: string | null, id: string, q: object) => ['staff', societyId, 'attendance', id, q] as const,
}

export function useStaffList(query: StaffListQuery) {
  const societyId = useSocietyStore((s) => s.societyId)
  return useQuery({
    queryKey: staffKeys.list(societyId, query),
    queryFn: ({ signal }) => staffApi.list(query, signal),
    placeholderData: keepPreviousData,
    enabled: !!societyId,
  })
}

export function useStaff(id: string | undefined) {
  const societyId = useSocietyStore((s) => s.societyId)
  return useQuery({
    queryKey: staffKeys.detail(societyId, id ?? ''),
    queryFn: ({ signal }) => staffApi.get(id!, signal),
    enabled: !!id && !!societyId,
  })
}

export function useStaffAttendance(id: string | undefined, query: { from?: string; page?: number; size?: number }) {
  const societyId = useSocietyStore((s) => s.societyId)
  return useQuery({
    queryKey: staffKeys.attendance(societyId, id ?? '', query),
    queryFn: ({ signal }) => staffApi.attendance(id!, query, signal),
    enabled: !!id && !!societyId,
    placeholderData: keepPreviousData,
  })
}

function useInvalidateStaff() {
  const qc = useQueryClient()
  return () => {
    qc.invalidateQueries({ queryKey: staffKeys.all })
    qc.invalidateQueries({ queryKey: ['dashboard'] })
  }
}

export function useCreateStaff() {
  const invalidate = useInvalidateStaff()
  return useMutation({ mutationFn: (body: StaffRequest) => staffApi.create(body), onSuccess: invalidate })
}

export function useUpdateStaff() {
  const invalidate = useInvalidateStaff()
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: StaffRequest }) => staffApi.update(id, body),
    onSuccess: invalidate,
  })
}

export function useUpdateStaffStatus() {
  const invalidate = useInvalidateStaff()
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: StatusRequest }) => staffApi.updateStatus(id, body),
    onSuccess: invalidate,
  })
}

export function useUploadStaffPhoto() {
  const invalidate = useInvalidateStaff()
  return useMutation({
    mutationFn: ({ id, file }: { id: string; file: File }) => staffApi.uploadPhoto(id, file),
    onSuccess: invalidate,
  })
}
