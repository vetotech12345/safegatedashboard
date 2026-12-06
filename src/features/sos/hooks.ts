import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { POLL } from '@/services/queryClient'
import { useAuthStore } from '@/store/authStore'
import { useSocietyStore } from '@/store/societyStore'
import type { Page } from '@/types/api'
import { sosApi } from './api'
import type { EmergencyAlert, ResolveAlertRequest } from './types'

/** Every open alert of the society fits one page; the monitor never paginates. */
export const ACTIVE_ALERTS_PAGE_SIZE = 100

export const sosKeys = {
  all: ['sos'] as const,
  active: (societyId: string | null) => ['sos', societyId, 'active'] as const,
}

/**
 * Open alerts, polled every 10 s (the backend has no push for the web). React Query skips the interval while the
 * tab is hidden (refetchIntervalInBackground is false) and refetches when it becomes visible again.
 */
export function useActiveAlerts() {
  const societyId = useSocietyStore((s) => s.societyId)
  return useQuery({
    queryKey: sosKeys.active(societyId),
    queryFn: ({ signal }) => sosApi.list({ active: true, size: ACTIVE_ALERTS_PAGE_SIZE }, signal),
    refetchInterval: POLL.sos,
    refetchIntervalInBackground: false,
    staleTime: 0,
    enabled: !!societyId,
  })
}

type ActivePage = Page<EmergencyAlert>

/**
 * Optimistic update of the active list: `change` returns the new page. The previous page is restored if the server
 * refuses, and the list is refetched either way so it ends up matching the server.
 */
function useOptimisticAlertMutation<TVars>(mutationFn: (vars: TVars) => Promise<EmergencyAlert>, change: (page: ActivePage, vars: TVars) => ActivePage) {
  const qc = useQueryClient()
  const societyId = useSocietyStore((s) => s.societyId)
  const key = sosKeys.active(societyId)
  return useMutation({
    mutationFn,
    onMutate: async (vars: TVars) => {
      await qc.cancelQueries({ queryKey: key })
      const previous = qc.getQueryData<ActivePage>(key)
      if (previous) qc.setQueryData<ActivePage>(key, change(previous, vars))
      return { previous }
    },
    onError: (_error, _vars, context) => {
      if (context?.previous) qc.setQueryData<ActivePage>(key, context.previous)
    },
    onSettled: () => qc.invalidateQueries({ queryKey: sosKeys.all }),
  })
}

export function useAcknowledgeAlert() {
  const user = useAuthStore((s) => s.user)
  return useOptimisticAlertMutation(
    (id: string) => sosApi.acknowledge(id),
    (page, id) => ({
      ...page,
      content: page.content.map((a) =>
        a.id === id && a.status === 'RAISED'
          ? { ...a, status: 'ACKNOWLEDGED', acknowledgedBy: { name: user?.name ?? 'You', mobile: user?.mobile ?? null }, acknowledgedAt: new Date().toISOString() }
          : a,
      ),
    }),
  )
}

export function useResolveAlert() {
  return useOptimisticAlertMutation(
    ({ id, body }: { id: string; body: ResolveAlertRequest }) => sosApi.resolve(id, body),
    // A resolved alert is no longer active: it leaves the monitor straight away.
    (page, { id }) => {
      const content = page.content.filter((a) => a.id !== id)
      return { ...page, content, numberOfElements: content.length, totalElements: Math.max(0, page.totalElements - (page.content.length - content.length)), empty: content.length === 0 }
    },
  )
}
