import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toApiError } from '@/services/apiError'
import { useSocietyStore } from '@/store/societyStore'
import { billingApi } from './api'
import type { BillListQuery, PaymentRequest, Period, RateConfigRequest } from './types'

export const billingKeys = {
  all: ['billing'] as const,
  rateConfig: (societyId: string | null) => ['billing', societyId, 'rate-config'] as const,
  bills: (societyId: string | null, q: BillListQuery) => ['billing', societyId, 'bills', q] as const,
  defaulters: (societyId: string | null, asOf: string) => ['billing', societyId, 'defaulters', asOf] as const,
}

const useSocietyId = () => useSocietyStore((s) => s.societyId)

/** `data` is null (not an error) while the society has never saved a rate configuration. */
export function useRateConfig() {
  const societyId = useSocietyId()
  return useQuery({
    queryKey: billingKeys.rateConfig(societyId),
    queryFn: async ({ signal }) => {
      try {
        return await billingApi.rateConfig(signal)
      } catch (e) {
        if (toApiError(e).code === 'RATE_CONFIG_NOT_SET') return null
        throw e
      }
    },
    enabled: !!societyId,
  })
}

export function useBills(query: BillListQuery) {
  const societyId = useSocietyId()
  return useQuery({
    queryKey: billingKeys.bills(societyId, query),
    queryFn: ({ signal }) => billingApi.bills(query, signal),
    placeholderData: keepPreviousData,
    enabled: !!societyId,
  })
}

export function useDefaulters(asOf: string) {
  const societyId = useSocietyId()
  return useQuery({
    queryKey: billingKeys.defaulters(societyId, asOf),
    queryFn: ({ signal }) => billingApi.defaulters(asOf, signal),
    enabled: !!societyId && !!asOf,
  })
}

function useBillingMutation<TVars, TResult>(fn: (vars: TVars) => Promise<TResult>) {
  const qc = useQueryClient()
  return useMutation({ mutationFn: fn, onSuccess: () => qc.invalidateQueries({ queryKey: billingKeys.all }) })
}

export const useSaveRateConfig = () => useBillingMutation((body: RateConfigRequest) => billingApi.saveRateConfig(body))
/** Preview saves nothing, so it does not invalidate anything. */
export const usePreviewBills = () => useMutation({ mutationFn: (period: Period) => billingApi.preview(period) })
export const useGenerateBills = () => useBillingMutation(({ period, key }: { period: Period; key: string }) => billingApi.generate(period, key))
export const useRecordPayment = () => useBillingMutation(({ id, body }: { id: string; body: PaymentRequest }) => billingApi.recordPayment(id, body))
