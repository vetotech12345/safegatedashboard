import { api, cleanParams } from '@/services/apiClient'
import type { Page } from '@/types/api'
import type {
  Allocation,
  AllocationListQuery,
  Availability,
  BulkCreateSlotsRequest,
  ConfirmPaymentRequest,
  CreateAllocationRequest,
  CreateAreaRequest,
  CreateRateRequest,
  CreateSlotRequest,
  CreateVehicleRequest,
  DecideRequest,
  GateParkingDashboard,
  IssuePermitRequest,
  ManualPaymentRequest,
  OccupancyReport,
  ParkingArea,
  ParkingOverview,
  ParkingRequest,
  ParkingSession,
  ParkingSettings,
  ParkingSettingsRequest,
  ParkingSlot,
  ParkingUsage,
  Payment,
  PaymentListQuery,
  Permit,
  PermitListQuery,
  Quote,
  QuoteRequest,
  Rate,
  RateListQuery,
  Receipt,
  ReportRangeQuery,
  RequestListQuery,
  RequestStatus,
  RevenueReport,
  SearchField,
  SessionListQuery,
  SessionsReport,
  SessionsReportQuery,
  SlotListQuery,
  TransferAllocationRequest,
  UpdateAllocationRequest,
  UpdateAreaRequest,
  UpdateRateRequest,
  UpdateSlotRequest,
  UpdateVehicleRequest,
  Vehicle,
  VehicleCategory,
  VehicleListQuery,
  VehicleSearchResult,
  VehicleType,
  WaiverRequest,
} from './types'

const data = <T,>(r: { data: T }) => r.data

/** vehicle/controller/VehicleController.java */
export const vehiclesApi = {
  list: (query: VehicleListQuery, signal?: AbortSignal) => api.get<Page<Vehicle>>('/vehicles', { params: cleanParams(query), signal }).then(data),
  get: (id: string, signal?: AbortSignal) => api.get<Vehicle>(`/vehicles/${id}`, { signal }).then(data),
  create: (body: CreateVehicleRequest) => api.post<Vehicle>('/vehicles', body).then(data),
  update: (id: string, body: UpdateVehicleRequest) => api.patch<Vehicle>(`/vehicles/${id}`, body).then(data),
  approve: (id: string, remarks?: string) => api.post<Vehicle>(`/vehicles/${id}/approve`, { remarks: remarks || null }).then(data),
  reject: (id: string, remarks: string) => api.post<Vehicle>(`/vehicles/${id}/reject`, { remarks }).then(data),
  suspend: (id: string, remarks: string) => api.post<Vehicle>(`/vehicles/${id}/suspend`, { remarks }).then(data),
  /** Array (max 20). Owners are role labels; no contact data. */
  search: (q: string, by?: SearchField, category?: VehicleCategory, signal?: AbortSignal) =>
    api.get<VehicleSearchResult[]>('/parking/vehicles/search', { params: cleanParams({ q, by, category }), signal }).then(data),
}

/** parking/controller/* , parkingpayment/controller/*, parkingreport/controller/* */
export const parkingApi = {
  // settings (ParkingInventoryController)
  settings: (societyId: string, signal?: AbortSignal, headers?: Record<string, string>) =>
    api.get<ParkingSettings>(`/societies/${societyId}/parking/settings`, { signal, headers }).then(data),
  updateSettings: (societyId: string, body: ParkingSettingsRequest) =>
    api.put<ParkingSettings>(`/societies/${societyId}/parking/settings`, body).then(data),

  // areas
  areas: (includeInactive: boolean, signal?: AbortSignal) =>
    api.get<ParkingArea[]>('/parking/areas', { params: { includeInactive }, signal }).then(data),
  area: (id: string, signal?: AbortSignal) => api.get<ParkingArea>(`/parking/areas/${id}`, { signal }).then(data),
  createArea: (body: CreateAreaRequest) => api.post<ParkingArea>('/parking/areas', body).then(data),
  updateArea: (id: string, body: UpdateAreaRequest) => api.patch<ParkingArea>(`/parking/areas/${id}`, body).then(data),

  // slots
  slots: (query: SlotListQuery, signal?: AbortSignal) =>
    api.get<Page<ParkingSlot>>('/parking/slots', { params: cleanParams(query), signal }).then(data),
  slot: (id: string, signal?: AbortSignal) => api.get<ParkingSlot>(`/parking/slots/${id}`, { signal }).then(data),
  createSlot: (body: CreateSlotRequest) => api.post<ParkingSlot>('/parking/slots', body).then(data),
  bulkCreateSlots: (body: BulkCreateSlotsRequest) => api.post<ParkingSlot[]>('/parking/slots/bulk', body).then(data),
  updateSlot: (id: string, body: UpdateSlotRequest) => api.patch<ParkingSlot>(`/parking/slots/${id}`, body).then(data),
  availability: (query: { usage?: ParkingUsage; vehicleType?: VehicleType; from?: string; until?: string }, signal?: AbortSignal) =>
    api.get<Availability>('/parking/availability', { params: cleanParams(query), signal }).then(data),

  // allocations & permits (ParkingAllocationController)
  allocations: (query: AllocationListQuery, signal?: AbortSignal) =>
    api.get<Page<Allocation>>('/parking/allocations', { params: cleanParams(query), signal }).then(data),
  allocation: (id: string, signal?: AbortSignal) => api.get<Allocation>(`/parking/allocations/${id}`, { signal }).then(data),
  createAllocation: (body: CreateAllocationRequest) => api.post<Allocation>('/parking/allocations', body).then(data),
  updateAllocation: (id: string, body: UpdateAllocationRequest) => api.patch<Allocation>(`/parking/allocations/${id}`, body).then(data),
  transferAllocation: (id: string, body: TransferAllocationRequest) =>
    api.post<Allocation>(`/parking/allocations/${id}/transfer`, body).then(data),
  permits: (query: PermitListQuery, signal?: AbortSignal) =>
    api.get<Page<Permit>>('/parking/permits', { params: cleanParams(query), signal }).then(data),
  permit: (id: string, signal?: AbortSignal) => api.get<Permit>(`/parking/permits/${id}`, { signal }).then(data),
  issuePermit: (body: IssuePermitRequest) => api.post<Permit>('/parking/permits', body).then(data),
  revokePermit: (id: string, reason: string) => api.post<Permit>(`/parking/permits/${id}/revoke`, { reason }).then(data),

  // requests (ParkingRequestController)
  requests: (query: RequestListQuery, signal?: AbortSignal) =>
    api.get<Page<ParkingRequest>>('/parking/requests', { params: cleanParams(query), signal }).then(data),
  visitorRequests: (query: { status?: RequestStatus; page?: number; size?: number }, signal?: AbortSignal) =>
    api.get<Page<ParkingRequest>>('/parking/visitor-requests', { params: cleanParams(query), signal }).then(data),
  request: (id: string, signal?: AbortSignal) => api.get<ParkingRequest>(`/parking/requests/${id}`, { signal }).then(data),
  approveRequest: (id: string, body: DecideRequest) => api.post<ParkingRequest>(`/parking/requests/${id}/approve`, body).then(data),
  rejectRequest: (id: string, remarks: string) => api.post<ParkingRequest>(`/parking/requests/${id}/reject`, { remarks }).then(data),

  // sessions (ParkingGateController) — entry/exit are guard-only and not exposed here
  sessions: (query: SessionListQuery, signal?: AbortSignal) =>
    api.get<Page<ParkingSession>>('/parking/sessions', { params: cleanParams(query), signal }).then(data),
  session: (id: string, signal?: AbortSignal) => api.get<ParkingSession>(`/parking/sessions/${id}`, { signal }).then(data),
  cancelSession: (id: string, reason: string) => api.post<ParkingSession>(`/parking/sessions/${id}/cancel`, { reason }).then(data),
  gateDashboard: (signal?: AbortSignal) => api.get<GateParkingDashboard>('/guards/parking/dashboard', { signal }).then(data),

  // pricing & payments (ParkingPaymentController)
  rates: (query: RateListQuery, signal?: AbortSignal) => api.get<Rate[]>('/parking/rates', { params: cleanParams(query), signal }).then(data),
  rate: (id: string, signal?: AbortSignal) => api.get<Rate>(`/parking/rates/${id}`, { signal }).then(data),
  createRate: (body: CreateRateRequest) => api.post<Rate>('/parking/rates', body).then(data),
  updateRate: (id: string, body: UpdateRateRequest) => api.patch<Rate>(`/parking/rates/${id}`, body).then(data),
  /** Server-computed charge. The dashboard never prices anything itself. */
  quote: (body: QuoteRequest) => api.post<Quote>('/parking/quotes', body).then(data),
  payments: (query: PaymentListQuery, signal?: AbortSignal) =>
    api.get<Page<Payment>>('/parking/payments', { params: cleanParams(query), signal }).then(data),
  payment: (id: string, signal?: AbortSignal) => api.get<Payment>(`/parking/payments/${id}`, { signal }).then(data),
  recordManualPayment: (body: ManualPaymentRequest) => api.post<Payment>('/parking/payments/manual', body).then(data),
  confirmPayment: (id: string, body: ConfirmPaymentRequest) => api.post<Payment>(`/parking/payments/${id}/confirm`, body).then(data),
  failPayment: (id: string, reason: string) => api.post<Payment>(`/parking/payments/${id}/fail`, { reason }).then(data),
  refundPayment: (id: string, reason: string) => api.post<Payment>(`/parking/payments/${id}/refund`, { reason }).then(data),
  waive: (body: WaiverRequest) => api.post<Payment>('/parking/payments/waivers', body).then(data),
  receipt: (id: string, signal?: AbortSignal) => api.get<Receipt>(`/parking/receipts/${id}`, { signal }).then(data),

  // reports (ParkingReportController)
  overview: (signal?: AbortSignal, headers?: Record<string, string>) =>
    api.get<ParkingOverview>('/parking/reports/overview', { signal, headers }).then(data),
  occupancy: (signal?: AbortSignal) => api.get<OccupancyReport>('/parking/reports/occupancy', { signal }).then(data),
  sessionsReport: (query: SessionsReportQuery, signal?: AbortSignal) =>
    api.get<SessionsReport>('/parking/reports/sessions', { params: cleanParams(query), signal }).then(data),
  revenueReport: (query: ReportRangeQuery, signal?: AbortSignal) =>
    api.get<RevenueReport>('/parking/reports/revenue', { params: cleanParams(query), signal }).then(data),
}
