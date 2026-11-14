import { api, cleanParams } from '@/services/apiClient'
import type { Page } from '@/types/api'
import type { Delivery, DeliveryListQuery } from './types'

/** deliveries/controller/DeliveryController.java — read-only for admins (guards and residents act in the app). */
export const deliveriesApi = {
  list: (query: DeliveryListQuery, signal?: AbortSignal) =>
    api.get<Page<Delivery>>('/deliveries', { params: cleanParams(query), signal }).then((r) => r.data),
  get: (id: string, signal?: AbortSignal) => api.get<Delivery>(`/deliveries/${id}`, { signal }).then((r) => r.data),
}
