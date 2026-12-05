import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { POLL } from '@/services/queryClient'
import { useSocietyStore } from '@/store/societyStore'
import { deliveriesApi } from './api'
import type { DeliveryListQuery } from './types'

export const deliveryKeys = {
  all: ['deliveries'] as const,
  list: (societyId: string | null, q: DeliveryListQuery) => ['deliveries', societyId, 'list', q] as const,
  detail: (societyId: string | null, id: string) => ['deliveries', societyId, 'detail', id] as const,
}

export function useDeliveries(query: DeliveryListQuery, options: { poll?: boolean; enabled?: boolean } = {}) {
  const societyId = useSocietyStore((s) => s.societyId)
  return useQuery({
    queryKey: deliveryKeys.list(societyId, query),
    queryFn: ({ signal }) => deliveriesApi.list(query, signal),
    placeholderData: keepPreviousData,
    refetchInterval: options.poll === false ? false : POLL.visitors,
    enabled: !!societyId && options.enabled !== false,
  })
}

export function useDelivery(id: string | undefined) {
  const societyId = useSocietyStore((s) => s.societyId)
  return useQuery({
    queryKey: deliveryKeys.detail(societyId, id ?? ''),
    queryFn: ({ signal }) => deliveriesApi.get(id!, signal),
    enabled: !!id && !!societyId,
    refetchInterval: POLL.visitors,
  })
}
