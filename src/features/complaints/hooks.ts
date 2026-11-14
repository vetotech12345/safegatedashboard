import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useSocietyStore } from '@/store/societyStore'
import { complaintsApi } from './api'
import type { CommentRequest, ComplaintListQuery, ComplaintStatusRequest, UpdateComplaintRequest } from './types'

export const complaintKeys = {
  all: ['complaints'] as const,
  list: (societyId: string | null, q: ComplaintListQuery) => ['complaints', societyId, 'list', q] as const,
  detail: (societyId: string | null, id: string) => ['complaints', societyId, 'detail', id] as const,
}

export function useComplaints(query: ComplaintListQuery) {
  const societyId = useSocietyStore((s) => s.societyId)
  return useQuery({
    queryKey: complaintKeys.list(societyId, query),
    queryFn: ({ signal }) => complaintsApi.list(query, signal),
    placeholderData: keepPreviousData,
    enabled: !!societyId,
  })
}

export function useComplaint(id: string | undefined) {
  const societyId = useSocietyStore((s) => s.societyId)
  return useQuery({
    queryKey: complaintKeys.detail(societyId, id ?? ''),
    queryFn: ({ signal }) => complaintsApi.get(id!, signal),
    enabled: !!id && !!societyId,
  })
}

function useInvalidateComplaints() {
  const qc = useQueryClient()
  return () => {
    qc.invalidateQueries({ queryKey: complaintKeys.all })
    qc.invalidateQueries({ queryKey: ['dashboard'] })
    qc.invalidateQueries({ queryKey: ['reports'] })
  }
}

export function useChangeComplaintStatus(id: string) {
  const invalidate = useInvalidateComplaints()
  return useMutation({
    mutationFn: (body: ComplaintStatusRequest) => complaintsApi.changeStatus(id, body),
    onSuccess: invalidate,
  })
}

export function useUpdateComplaint(id: string) {
  const invalidate = useInvalidateComplaints()
  return useMutation({ mutationFn: (body: UpdateComplaintRequest) => complaintsApi.update(id, body), onSuccess: invalidate })
}

export function useAddComplaintComment(id: string) {
  const invalidate = useInvalidateComplaints()
  return useMutation({ mutationFn: (body: CommentRequest) => complaintsApi.comment(id, body), onSuccess: invalidate })
}
