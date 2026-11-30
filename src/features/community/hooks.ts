import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { fetchAllPages } from '@/services/fetchAllPages'
import { useAuthStore } from '@/store/authStore'
import { useSocietyStore } from '@/store/societyStore'
import { eventsApi, pollsApi } from './api'
import { eventItem, fromEventPage, fromPollPage, markPollClosed, mergeItems, pollItem, VIEW_SCOPE } from './model'
import type { CancelEventRequest, CommunityList, CommunityView } from './types'

/** ALL loads up to this many pages of 100 per scope (4 scopes). Beyond that the view says it is incomplete. */
const ALL_MAX_PAGES = 5

export const communityKeys = {
  all: ['community'] as const,
  society: (societyId: string | null) => ['community', societyId] as const,
  list: (societyId: string | null, view: CommunityView, page: number, size: number) =>
    ['community', societyId, 'list', view, view === 'ALL' ? null : { page, size }] as const,
}

async function loadAll(signal?: AbortSignal): Promise<CommunityList> {
  const opts = { maxPages: ALL_MAX_PAGES }
  const [open, closed, upcoming, past] = await Promise.all([
    fetchAllPages((page, size) => pollsApi.list({ scope: 'OPEN', page, size }, signal), opts),
    fetchAllPages((page, size) => pollsApi.list({ scope: 'CLOSED', page, size }, signal), opts),
    fetchAllPages((page, size) => eventsApi.list({ scope: 'UPCOMING', page, size }, signal), opts),
    fetchAllPages((page, size) => eventsApi.list({ scope: 'PAST', page, size }, signal), opts),
  ])
  const items = mergeItems([
    ...open.items.map((p) => pollItem(p, 'OPEN')),
    ...closed.items.map((p) => pollItem(p, 'CLOSED')),
    ...upcoming.items.map((e) => eventItem(e, 'UPCOMING')),
    ...past.items.map((e) => eventItem(e, 'PAST')),
  ])
  return { items, totalElements: items.length, totalPages: 1, clientPaged: true, complete: [open, closed, upcoming, past].every((r) => r.complete) }
}

/**
 * One moderation view. Single-scope views use the backend's pagination; ALL combines the four scopes in the browser
 * (the contract has no combined endpoint) and the page cuts it client-side.
 */
export function useCommunityList(view: CommunityView, page: number, size: number) {
  const societyId = useSocietyStore((s) => s.societyId)
  return useQuery({
    queryKey: communityKeys.list(societyId, view, page, size),
    queryFn: async ({ signal }): Promise<CommunityList> => {
      if (view === 'ALL') return loadAll(signal)
      const target = VIEW_SCOPE[view]
      return target.kind === 'poll'
        ? fromPollPage(await pollsApi.list({ scope: target.scope, page, size }, signal), target.scope)
        : fromEventPage(await eventsApi.list({ scope: target.scope, page, size }, signal), target.scope)
    },
    placeholderData: keepPreviousData,
    enabled: !!societyId,
  })
}

/** Close a poll early. Optimistic in every cached view; restored if the server refuses, refetched either way. */
export function useClosePoll() {
  const qc = useQueryClient()
  const societyId = useSocietyStore((s) => s.societyId)
  const user = useAuthStore((s) => s.user)
  const scope = communityKeys.society(societyId)
  return useMutation({
    mutationFn: (pollId: string) => pollsApi.close(pollId),
    onMutate: async (pollId: string) => {
      await qc.cancelQueries({ queryKey: scope })
      const snapshots = qc.getQueriesData<CommunityList>({ queryKey: scope })
      const by = { id: user?.id ?? '', name: user?.name ?? 'You' }
      const at = new Date().toISOString()
      qc.setQueriesData<CommunityList>({ queryKey: scope }, (list) => (list ? markPollClosed(list, pollId, by, at) : list))
      return { snapshots }
    },
    onError: (_error, _pollId, context) => {
      context?.snapshots.forEach(([key, data]) => qc.setQueryData(key, data))
    },
    onSettled: () => qc.invalidateQueries({ queryKey: communityKeys.all }),
  })
}

export function useCancelEvent() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: CancelEventRequest }) => eventsApi.cancel(id, body),
    onSuccess: () => qc.invalidateQueries({ queryKey: communityKeys.all }),
  })
}
