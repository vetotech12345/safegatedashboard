import { useQuery } from '@tanstack/react-query'
import { fetchAllPages } from '@/services/fetchAllPages'
import { useSocietyStore } from '@/store/societyStore'
import type { Page } from '@/types/api'
import { gatePassesApi, kidPassesApi } from './api'
import type { GatePass, KidExitPass, PassListQuery } from './types'

/** Up to 10 pages of 100 per scope. Beyond that the page says the log is incomplete. */
const MAX_PAGES = 10

export const passKeys = {
  all: ['passes'] as const,
  gate: (societyId: string | null) => ['passes', societyId, 'gate', 'all'] as const,
  kid: (societyId: string | null) => ['passes', societyId, 'kid', 'all'] as const,
}

export interface PassLog<T> {
  items: T[]
  /** Total the server reported (both scopes). */
  total: number
  complete: boolean
}

/** Every pass of both scopes, newest validity window first. Filters then run in the browser. */
async function loadLog<T extends { validFrom: string }>(list: (q: PassListQuery, signal?: AbortSignal) => Promise<Page<T>>, signal?: AbortSignal): Promise<PassLog<T>> {
  const [current, past] = await Promise.all(
    (['CURRENT', 'PAST'] as const).map((scope) => fetchAllPages((page, size) => list({ scope, page, size }, signal), { maxPages: MAX_PAGES })),
  )
  const items = [...current.items, ...past.items].sort((a, b) => b.validFrom.localeCompare(a.validFrom))
  return { items, total: current.total + past.total, complete: current.complete && past.complete }
}

export function useGatePassLog() {
  const societyId = useSocietyStore((s) => s.societyId)
  return useQuery({
    queryKey: passKeys.gate(societyId),
    queryFn: ({ signal }) => loadLog<GatePass>(gatePassesApi.list, signal),
    enabled: !!societyId,
  })
}

export function useKidPassLog() {
  const societyId = useSocietyStore((s) => s.societyId)
  return useQuery({
    queryKey: passKeys.kid(societyId),
    queryFn: ({ signal }) => loadLog<KidExitPass>(kidPassesApi.list, signal),
    enabled: !!societyId,
  })
}
