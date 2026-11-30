import { MutationCache, QueryClient } from '@tanstack/react-query'
import { toApiError } from './apiError'

function shouldRetry(failureCount: number, error: unknown) {
  const e = toApiError(error)
  // Client errors will not succeed on retry; 401 is handled by the refresh interceptor.
  if (e.status !== null && e.status >= 400 && e.status < 500) return false
  if (e.kind === 'cancelled') return false
  return failureCount < 2
}

export function createQueryClient() {
  return new QueryClient({
    queryCache: undefined,
    mutationCache: new MutationCache(),
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        gcTime: 5 * 60_000,
        retry: shouldRetry,
        refetchOnWindowFocus: true,
      },
      mutations: { retry: false },
    },
  })
}

/** Polling intervals. The backend has no WebSocket/SSE, so live views poll. */
export const POLL = {
  sos: 10_000,
  visitors: 15_000,
  dashboard: 30_000,
  notifications: 60_000,
} as const
