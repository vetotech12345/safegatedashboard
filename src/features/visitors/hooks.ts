import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { POLL } from '@/services/queryClient'
import { useSocietyStore } from '@/store/societyStore'
import { visitorsApi } from './api'
import type { VisitorListQuery, VisitorScope } from './types'

export const visitorKeys = {
  all: ['visitors'] as const,
  list: (societyId: string | null, q: VisitorListQuery) => ['visitors', societyId, 'list', q] as const,
  detail: (societyId: string | null, id: string) => ['visitors', societyId, 'detail', id] as const,
  invitations: (societyId: string | null, q: object) => ['visitors', societyId, 'invitations', q] as const,
}

/** Polls: guards and residents change visitor status from the mobile app (no push to the web). */
export function useVisitors(query: VisitorListQuery, options: { poll?: boolean; enabled?: boolean } = {}) {
  const societyId = useSocietyStore((s) => s.societyId)
  return useQuery({
    queryKey: visitorKeys.list(societyId, query),
    queryFn: ({ signal }) => visitorsApi.list(query, signal),
    placeholderData: keepPreviousData,
    refetchInterval: options.poll === false ? false : POLL.visitors,
    enabled: !!societyId && options.enabled !== false,
  })
}

export function useVisitor(id: string | undefined) {
  const societyId = useSocietyStore((s) => s.societyId)
  return useQuery({
    queryKey: visitorKeys.detail(societyId, id ?? ''),
    queryFn: ({ signal }) => visitorsApi.get(id!, signal),
    enabled: !!id && !!societyId,
    refetchInterval: POLL.visitors,
  })
}

export function useInvitations(query: { scope?: VisitorScope; page?: number; size?: number }, options: { enabled?: boolean } = {}) {
  const societyId = useSocietyStore((s) => s.societyId)
  return useQuery({
    queryKey: visitorKeys.invitations(societyId, query),
    queryFn: ({ signal }) => visitorsApi.invitations(query, signal),
    placeholderData: keepPreviousData,
    refetchInterval: POLL.visitors,
    enabled: !!societyId && options.enabled !== false,
  })
}
