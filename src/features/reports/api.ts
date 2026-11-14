import { api, cleanParams } from '@/services/apiClient'
import type { Page } from '@/types/api'
import type {
  AdminDashboard,
  AuditLog,
  AuditQuery,
  ComplaintReport,
  DeliveryReport,
  ReportRange,
  VisitorReport,
} from './types'

/** reports/controller/DashboardController.java and audit/controller/AuditController.java */
export const reportsApi = {
  dashboard: (societyId?: string, signal?: AbortSignal) =>
    api.get<AdminDashboard>('/admin/dashboard', { params: cleanParams({ societyId }), signal }).then((r) => r.data),
  visitors: (range: ReportRange, signal?: AbortSignal) =>
    api.get<VisitorReport>('/reports/visitors', { params: cleanParams(range), signal }).then((r) => r.data),
  deliveries: (range: ReportRange, signal?: AbortSignal) =>
    api.get<DeliveryReport>('/reports/deliveries', { params: cleanParams(range), signal }).then((r) => r.data),
  complaints: (range: ReportRange, signal?: AbortSignal) =>
    api.get<ComplaintReport>('/reports/complaints', { params: cleanParams(range), signal }).then((r) => r.data),
  /**
   * Audit log. `platformWide` drops the X-Society-Id header so a super admin sees every society
   * (the backend only allows that for SUPER_ADMIN).
   */
  audit: (query: AuditQuery, options: { platformWide?: boolean; signal?: AbortSignal } = {}) =>
    api
      .get<Page<AuditLog>>('/audit-logs', {
        params: cleanParams(query),
        signal: options.signal,
        noSocietyHeader: options.platformWide,
      })
      .then((r) => r.data),
}
