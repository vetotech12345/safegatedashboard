import { api, cleanParams } from '@/services/apiClient'
import type { Page } from '@/types/api'
import type { Bill, BillListQuery, BillRunPreview, BillRunResult, Defaulter, PaymentRequest, Period, RateConfig, RateConfigRequest } from './types'

/** PROPOSED endpoints (docs/contracts/billing.md), not in the backend yet. */
export const billingApi = {
  rateConfig: (signal?: AbortSignal) => api.get<RateConfig>('/billing/rate-config', { signal }).then((r) => r.data),
  saveRateConfig: (body: RateConfigRequest) => api.put<RateConfig>('/billing/rate-config', body).then((r) => r.data),
  preview: (period: Period) => api.post<BillRunPreview>('/billing/runs/preview', { period }).then((r) => r.data),
  /** The Idempotency-Key makes a retried request safe; the (flat, period) rule makes a second run safe. */
  generate: (period: Period, idempotencyKey: string) =>
    api.post<BillRunResult>('/billing/runs', { period }, { headers: { 'Idempotency-Key': idempotencyKey } }).then((r) => r.data),
  bills: (query: BillListQuery, signal?: AbortSignal) => api.get<Page<Bill>>('/billing/bills', { params: cleanParams(query), signal }).then((r) => r.data),
  bill: (id: string, signal?: AbortSignal) => api.get<Bill>(`/billing/bills/${id}`, { signal }).then((r) => r.data),
  recordPayment: (id: string, body: PaymentRequest) => api.post<Bill>(`/billing/bills/${id}/payments`, body).then((r) => r.data),
  defaulters: (asOf: string, signal?: AbortSignal) => api.get<Defaulter[]>('/billing/defaulters', { params: { asOf }, signal }).then((r) => r.data),
}
