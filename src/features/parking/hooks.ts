import { keepPreviousData, useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import { useSocietyStore } from '@/store/societyStore'
import type { Page } from '@/types/api'
import { parkingApi, vehiclesApi } from './api'
import type {
  AllocationListQuery,
  BulkCreateSlotsRequest,
  ConfirmPaymentRequest,
  CreateAllocationRequest,
  CreateAreaRequest,
  CreateRateRequest,
  CreateSlotRequest,
  CreateVehicleRequest,
  DecideRequest,
  IssuePermitRequest,
  ManualPaymentRequest,
  ParkingRequest,
  ParkingSettingsRequest,
  ParkingSlot,
  ParkingUsage,
  Payment,
  PaymentListQuery,
  PaymentStatus,
  PermitListQuery,
  QuoteRequest,
  RateListQuery,
  ReportRangeQuery,
  RequestListQuery,
  RequestStatus,
  SessionListQuery,
  SessionsReportQuery,
  SlotListQuery,
  TransferAllocationRequest,
  UpdateAllocationRequest,
  UpdateAreaRequest,
  UpdateRateRequest,
  UpdateSlotRequest,
  UpdateVehicleRequest,
  VehicleListQuery,
  VehicleType,
  WaiverRequest,
} from './types'

/** Live views poll (the backend has no WebSocket/SSE). */
export const LIVE_REFRESH_MS = 15_000
const OVERVIEW_REFRESH_MS = 30_000

/** Every key starts with 'parking' and the selected society, so a society switch never shows stale data. */
export const parkingKeys = {
  all: ['parking'] as const,
  scope: (societyId: string | null, ...rest: unknown[]) => ['parking', societyId, ...rest] as const,
}

function useSocietyId() {
  return useSocietyStore((s) => s.societyId)
}

// ================================================================ queries

export function useVehicles(query: VehicleListQuery, options: { enabled?: boolean } = {}) {
  const societyId = useSocietyId()
  return useQuery({
    queryKey: parkingKeys.scope(societyId, 'vehicles', query),
    queryFn: ({ signal }) => vehiclesApi.list(query, signal),
    placeholderData: keepPreviousData,
    enabled: !!societyId && options.enabled !== false,
  })
}

export function useVehicle(id: string | undefined) {
  const societyId = useSocietyId()
  return useQuery({
    queryKey: parkingKeys.scope(societyId, 'vehicle', id),
    queryFn: ({ signal }) => vehiclesApi.get(id!, signal),
    enabled: !!societyId && !!id,
  })
}

export function useVehicleSearch(q: string, enabled: boolean) {
  const societyId = useSocietyId()
  return useQuery({
    queryKey: parkingKeys.scope(societyId, 'vehicle-search', q),
    queryFn: ({ signal }) => vehiclesApi.search(q, 'VEHICLE', undefined, signal),
    enabled: !!societyId && enabled && q.trim().length >= 2,
    staleTime: 10_000,
  })
}

export function useParkingSettings(societyIdOverride?: string) {
  const current = useSocietyId()
  const societyId = societyIdOverride ?? current
  return useQuery({
    queryKey: parkingKeys.scope(societyId, 'settings'),
    // A super admin viewing another society's page sends that society as context explicitly.
    queryFn: ({ signal }) => parkingApi.settings(societyId!, signal, societyIdOverride ? { 'X-Society-Id': societyIdOverride } : undefined),
    enabled: !!societyId,
  })
}

export function useParkingAreas(includeInactive = true) {
  const societyId = useSocietyId()
  return useQuery({
    queryKey: parkingKeys.scope(societyId, 'areas', includeInactive),
    queryFn: ({ signal }) => parkingApi.areas(includeInactive, signal),
    enabled: !!societyId,
  })
}

export function useParkingArea(id: string | undefined) {
  const societyId = useSocietyId()
  return useQuery({
    queryKey: parkingKeys.scope(societyId, 'area', id),
    queryFn: ({ signal }) => parkingApi.area(id!, signal),
    enabled: !!societyId && !!id,
  })
}

export function useSlots(query: SlotListQuery, options: { enabled?: boolean; refetchInterval?: number } = {}) {
  const societyId = useSocietyId()
  return useQuery({
    queryKey: parkingKeys.scope(societyId, 'slots', query),
    queryFn: ({ signal }) => parkingApi.slots(query, signal),
    placeholderData: keepPreviousData,
    enabled: !!societyId && options.enabled !== false,
    refetchInterval: options.refetchInterval,
  })
}

const SLOT_PAGE = 500
const SLOT_PAGES = 4

/**
 * Every slot matching the server filters (500 per page, up to 4 pages). Used where the backend has no status filter
 * (MISSING_PARKING_BACKEND_APIS MP-3): views are split by the server's own status fields. `complete` is false when
 * the society has more slots than were loaded.
 */
export function useAllSlots(query: Omit<SlotListQuery, 'page' | 'size'> = {}, options: { enabled?: boolean; fresh?: boolean; refetchInterval?: number } = {}) {
  const societyId = useSocietyId()
  return useQuery({
    queryKey: parkingKeys.scope(societyId, 'all-slots', query),
    enabled: !!societyId && options.enabled !== false,
    // Pickers ask for fresh availability every time they open (never trust a cached "free" slot).
    ...(options.fresh ? { staleTime: 0, refetchOnMount: 'always' as const } : {}),
    refetchInterval: options.refetchInterval,
    queryFn: async ({ signal }) => {
      const slots: ParkingSlot[] = []
      let total = 0
      for (let page = 0; page < SLOT_PAGES; page++) {
        const result = await parkingApi.slots({ ...query, page, size: SLOT_PAGE }, signal)
        slots.push(...result.content)
        total = result.totalElements
        if (result.last) break
      }
      return { slots, total, complete: slots.length >= total }
    },
  })
}

export function useSlot(id: string | undefined) {
  const societyId = useSocietyId()
  return useQuery({
    queryKey: parkingKeys.scope(societyId, 'slot', id),
    queryFn: ({ signal }) => parkingApi.slot(id!, signal),
    enabled: !!societyId && !!id,
  })
}

export function useAvailability(query: { usage?: ParkingUsage; vehicleType?: VehicleType; from?: string; until?: string }, enabled = true) {
  const societyId = useSocietyId()
  return useQuery({
    queryKey: parkingKeys.scope(societyId, 'availability', query),
    queryFn: ({ signal }) => parkingApi.availability(query, signal),
    enabled: !!societyId && enabled,
    staleTime: 0,
  })
}

export function useAllocations(query: AllocationListQuery, options: { enabled?: boolean } = {}) {
  const societyId = useSocietyId()
  return useQuery({
    queryKey: parkingKeys.scope(societyId, 'allocations', query),
    queryFn: ({ signal }) => parkingApi.allocations(query, signal),
    placeholderData: keepPreviousData,
    enabled: !!societyId && options.enabled !== false,
  })
}

export function usePermits(query: PermitListQuery, options: { enabled?: boolean } = {}) {
  const societyId = useSocietyId()
  return useQuery({
    queryKey: parkingKeys.scope(societyId, 'permits', query),
    queryFn: ({ signal }) => parkingApi.permits(query, signal),
    placeholderData: keepPreviousData,
    enabled: !!societyId && options.enabled !== false,
  })
}

export function useParkingRequests(query: RequestListQuery, options: { enabled?: boolean } = {}) {
  const societyId = useSocietyId()
  return useQuery({
    queryKey: parkingKeys.scope(societyId, 'requests', query),
    queryFn: ({ signal }) => parkingApi.requests(query, signal),
    placeholderData: keepPreviousData,
    enabled: !!societyId && options.enabled !== false,
    refetchInterval: LIVE_REFRESH_MS * 2,
  })
}

export function useVisitorParkingRequests(query: { status?: RequestStatus; page?: number; size?: number }, options: { enabled?: boolean } = {}) {
  const societyId = useSocietyId()
  return useQuery({
    queryKey: parkingKeys.scope(societyId, 'visitor-requests', query),
    queryFn: ({ signal }) => parkingApi.visitorRequests(query, signal),
    placeholderData: keepPreviousData,
    enabled: !!societyId && options.enabled !== false,
    refetchInterval: LIVE_REFRESH_MS * 2,
  })
}

export function useParkingRequest(id: string | undefined) {
  const societyId = useSocietyId()
  return useQuery({
    queryKey: parkingKeys.scope(societyId, 'request', id),
    queryFn: ({ signal }) => parkingApi.request(id!, signal),
    enabled: !!societyId && !!id,
  })
}

export function useSessions(query: SessionListQuery, options: { enabled?: boolean; live?: boolean } = {}) {
  const societyId = useSocietyId()
  return useQuery({
    queryKey: parkingKeys.scope(societyId, 'sessions', query),
    queryFn: ({ signal }) => parkingApi.sessions(query, signal),
    placeholderData: keepPreviousData,
    enabled: !!societyId && options.enabled !== false,
    refetchInterval: options.live ? LIVE_REFRESH_MS : undefined,
  })
}

export function useSession(id: string | undefined) {
  const societyId = useSocietyId()
  return useQuery({
    queryKey: parkingKeys.scope(societyId, 'session', id),
    queryFn: ({ signal }) => parkingApi.session(id!, signal),
    enabled: !!societyId && !!id,
    refetchInterval: LIVE_REFRESH_MS,
  })
}

export function useGateDashboard(options: { enabled?: boolean } = {}) {
  const societyId = useSocietyId()
  return useQuery({
    queryKey: parkingKeys.scope(societyId, 'gate-dashboard'),
    queryFn: ({ signal }) => parkingApi.gateDashboard(signal),
    enabled: !!societyId && options.enabled !== false,
    refetchInterval: LIVE_REFRESH_MS,
  })
}

export function useRates(query: RateListQuery = { includeInactive: true }) {
  const societyId = useSocietyId()
  return useQuery({
    queryKey: parkingKeys.scope(societyId, 'rates', query),
    queryFn: ({ signal }) => parkingApi.rates(query, signal),
    enabled: !!societyId,
  })
}

export function usePayments(query: PaymentListQuery, options: { enabled?: boolean } = {}) {
  const societyId = useSocietyId()
  return useQuery({
    queryKey: parkingKeys.scope(societyId, 'payments', query),
    queryFn: ({ signal }) => parkingApi.payments(query, signal),
    placeholderData: keepPreviousData,
    enabled: !!societyId && options.enabled !== false,
  })
}

/** Number of payments per status (each a size-1 page, so `totalElements` is the server's count). */
export function usePaymentCounts(statuses: PaymentStatus[], range: { from?: string; to?: string } = {}) {
  const societyId = useSocietyId()
  return useQueries({
    queries: statuses.map((status) => {
      const query: PaymentListQuery = { status, from: range.from, to: range.to, size: 1 }
      return {
        queryKey: parkingKeys.scope(societyId, 'payments', query),
        queryFn: ({ signal }: { signal: AbortSignal }) => parkingApi.payments(query, signal),
        enabled: !!societyId,
        select: (page: Page<Payment>) => page.totalElements,
      }
    }),
  })
}

/** Number of visitor parking requests per status. */
export function useVisitorRequestCounts(statuses: RequestStatus[]) {
  const societyId = useSocietyId()
  return useQueries({
    queries: statuses.map((status) => {
      const query = { status, size: 1 }
      return {
        queryKey: parkingKeys.scope(societyId, 'visitor-requests', query),
        queryFn: ({ signal }: { signal: AbortSignal }) => parkingApi.visitorRequests(query, signal),
        enabled: !!societyId,
        select: (page: Page<ParkingRequest>) => page.totalElements,
      }
    }),
  })
}

export function usePayment(id: string | undefined) {
  const societyId = useSocietyId()
  return useQuery({
    queryKey: parkingKeys.scope(societyId, 'payment', id),
    queryFn: ({ signal }) => parkingApi.payment(id!, signal),
    enabled: !!societyId && !!id,
  })
}

export function useReceipt(id: string | undefined) {
  const societyId = useSocietyId()
  return useQuery({
    queryKey: parkingKeys.scope(societyId, 'receipt', id),
    queryFn: ({ signal }) => parkingApi.receipt(id!, signal),
    enabled: !!societyId && !!id,
  })
}

/**
 * GET /parking/reports/overview. `societyIdOverride` lets a super admin read another society's figures on the
 * platform society page (sent as X-Society-Id; the backend validates it).
 */
export function useParkingOverview(options: { enabled?: boolean; societyIdOverride?: string } = {}) {
  const current = useSocietyId()
  const societyId = options.societyIdOverride ?? current
  return useQuery({
    queryKey: parkingKeys.scope(societyId, 'overview'),
    queryFn: ({ signal }) => parkingApi.overview(signal, options.societyIdOverride ? { 'X-Society-Id': options.societyIdOverride } : undefined),
    enabled: !!societyId && options.enabled !== false,
    refetchInterval: OVERVIEW_REFRESH_MS,
  })
}

export function useOccupancy(options: { enabled?: boolean } = {}) {
  const societyId = useSocietyId()
  return useQuery({
    queryKey: parkingKeys.scope(societyId, 'occupancy'),
    queryFn: ({ signal }) => parkingApi.occupancy(signal),
    enabled: !!societyId && options.enabled !== false,
    refetchInterval: OVERVIEW_REFRESH_MS,
  })
}

export function useSessionsReport(query: SessionsReportQuery, options: { enabled?: boolean } = {}) {
  const societyId = useSocietyId()
  return useQuery({
    queryKey: parkingKeys.scope(societyId, 'report-sessions', query),
    queryFn: ({ signal }) => parkingApi.sessionsReport(query, signal),
    placeholderData: keepPreviousData,
    enabled: !!societyId && options.enabled !== false,
  })
}

export function useRevenueReport(query: ReportRangeQuery, options: { enabled?: boolean } = {}) {
  const societyId = useSocietyId()
  return useQuery({
    queryKey: parkingKeys.scope(societyId, 'report-revenue', query),
    queryFn: ({ signal }) => parkingApi.revenueReport(query, signal),
    placeholderData: keepPreviousData,
    enabled: !!societyId && options.enabled !== false,
  })
}

// ================================================================ mutations

/**
 * After any parking write every parking query is refetched (slots, availability, allocations, reports…): the UI
 * never assumes availability from cached data, and the backend stays the authority on conflicts.
 */
function useInvalidateParking() {
  const qc = useQueryClient()
  return () => {
    qc.invalidateQueries({ queryKey: parkingKeys.all })
    qc.invalidateQueries({ queryKey: ['dashboard'] })
    qc.invalidateQueries({ queryKey: ['notifications'] })
  }
}

function useParkingMutation<TVars, TResult>(fn: (vars: TVars) => Promise<TResult>) {
  const invalidate = useInvalidateParking()
  return useMutation({ mutationFn: fn, onSettled: invalidate })
}

export const useUpdateParkingSettings = () =>
  useParkingMutation(({ societyId, body }: { societyId: string; body: ParkingSettingsRequest }) => parkingApi.updateSettings(societyId, body))

export const useCreateVehicle = () => useParkingMutation((body: CreateVehicleRequest) => vehiclesApi.create(body))
export const useUpdateVehicle = () =>
  useParkingMutation(({ id, body }: { id: string; body: UpdateVehicleRequest }) => vehiclesApi.update(id, body))
export const useApproveVehicle = () =>
  useParkingMutation(({ id, remarks }: { id: string; remarks?: string }) => vehiclesApi.approve(id, remarks))
export const useRejectVehicle = () => useParkingMutation(({ id, remarks }: { id: string; remarks: string }) => vehiclesApi.reject(id, remarks))
export const useSuspendVehicle = () => useParkingMutation(({ id, remarks }: { id: string; remarks: string }) => vehiclesApi.suspend(id, remarks))

export const useCreateArea = () => useParkingMutation((body: CreateAreaRequest) => parkingApi.createArea(body))
export const useUpdateArea = () => useParkingMutation(({ id, body }: { id: string; body: UpdateAreaRequest }) => parkingApi.updateArea(id, body))

export const useCreateSlot = () => useParkingMutation((body: CreateSlotRequest) => parkingApi.createSlot(body))
export const useBulkCreateSlots = () => useParkingMutation((body: BulkCreateSlotsRequest) => parkingApi.bulkCreateSlots(body))
export const useUpdateSlot = () => useParkingMutation(({ id, body }: { id: string; body: UpdateSlotRequest }) => parkingApi.updateSlot(id, body))

export const useCreateAllocation = () => useParkingMutation((body: CreateAllocationRequest) => parkingApi.createAllocation(body))
export const useUpdateAllocation = () =>
  useParkingMutation(({ id, body }: { id: string; body: UpdateAllocationRequest }) => parkingApi.updateAllocation(id, body))
export const useTransferAllocation = () =>
  useParkingMutation(({ id, body }: { id: string; body: TransferAllocationRequest }) => parkingApi.transferAllocation(id, body))

export const useIssuePermit = () => useParkingMutation((body: IssuePermitRequest) => parkingApi.issuePermit(body))
export const useRevokePermit = () => useParkingMutation(({ id, reason }: { id: string; reason: string }) => parkingApi.revokePermit(id, reason))

export const useApproveRequest = () =>
  useParkingMutation(({ id, body }: { id: string; body: DecideRequest }) => parkingApi.approveRequest(id, body))
export const useRejectRequest = () => useParkingMutation(({ id, remarks }: { id: string; remarks: string }) => parkingApi.rejectRequest(id, remarks))

export const useCancelSession = () => useParkingMutation(({ id, reason }: { id: string; reason: string }) => parkingApi.cancelSession(id, reason))

export const useCreateRate = () => useParkingMutation((body: CreateRateRequest) => parkingApi.createRate(body))
export const useUpdateRate = () => useParkingMutation(({ id, body }: { id: string; body: UpdateRateRequest }) => parkingApi.updateRate(id, body))

/** Server quote (estimate or the charge to close a session now). Not cached: every call is fresh. */
export function useQuote() {
  return useMutation({ mutationFn: (body: QuoteRequest) => parkingApi.quote(body) })
}

export const useRecordManualPayment = () => useParkingMutation((body: ManualPaymentRequest) => parkingApi.recordManualPayment(body))
export const useConfirmPayment = () =>
  useParkingMutation(({ id, body }: { id: string; body: ConfirmPaymentRequest }) => parkingApi.confirmPayment(id, body))
export const useFailPayment = () => useParkingMutation(({ id, reason }: { id: string; reason: string }) => parkingApi.failPayment(id, reason))
export const useRefundPayment = () => useParkingMutation(({ id, reason }: { id: string; reason: string }) => parkingApi.refundPayment(id, reason))
export const useWaiveCharge = () => useParkingMutation((body: WaiverRequest) => parkingApi.waive(body))
