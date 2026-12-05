import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useSocietyStore } from '@/store/societyStore'
import { noticesApi } from './api'
import type { NoticeListQuery, NoticeRequest } from './types'

export const noticeKeys = {
  all: ['notices'] as const,
  list: (societyId: string | null, q: NoticeListQuery) => ['notices', societyId, 'list', q] as const,
  detail: (societyId: string | null, id: string) => ['notices', societyId, 'detail', id] as const,
}

export function useNotices(query: NoticeListQuery, options: { enabled?: boolean } = {}) {
  const societyId = useSocietyStore((s) => s.societyId)
  return useQuery({
    queryKey: noticeKeys.list(societyId, query),
    queryFn: ({ signal }) => noticesApi.list(query, signal),
    placeholderData: keepPreviousData,
    enabled: !!societyId && options.enabled !== false,
  })
}

export function useNotice(id: string | undefined) {
  const societyId = useSocietyStore((s) => s.societyId)
  return useQuery({
    queryKey: noticeKeys.detail(societyId, id ?? ''),
    queryFn: ({ signal }) => noticesApi.get(id!, signal),
    enabled: !!id && !!societyId,
  })
}

function useInvalidateNotices() {
  const qc = useQueryClient()
  return () => qc.invalidateQueries({ queryKey: noticeKeys.all })
}

export function useCreateNotice() {
  const invalidate = useInvalidateNotices()
  return useMutation({ mutationFn: (body: NoticeRequest) => noticesApi.create(body), onSuccess: invalidate })
}

export function useUpdateNotice() {
  const invalidate = useInvalidateNotices()
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: NoticeRequest }) => noticesApi.update(id, body),
    onSuccess: invalidate,
  })
}

export function usePublishNotice() {
  const invalidate = useInvalidateNotices()
  return useMutation({ mutationFn: (id: string) => noticesApi.publish(id), onSuccess: invalidate })
}

export function useDeleteNotice() {
  const invalidate = useInvalidateNotices()
  return useMutation({ mutationFn: (id: string) => noticesApi.remove(id), onSuccess: invalidate })
}

export function useAttachToNotice() {
  const invalidate = useInvalidateNotices()
  return useMutation({
    mutationFn: ({ id, file, name }: { id: string; file: File; name?: string }) => noticesApi.attach(id, file, name),
    onSuccess: invalidate,
  })
}
