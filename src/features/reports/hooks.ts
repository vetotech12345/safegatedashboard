import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { POLL } from '@/services/queryClient'
import { useSocietyStore } from '@/store/societyStore'
import { reportsApi } from './api'
import type { AuditQuery, ReportRange } from './types'

export const reportKeys = {
  dashboard: (societyId: string | null) => ['dashboard', societyId] as const,
  visitors: (societyId: string | null, r: ReportRange) => ['reports', societyId, 'visitors', r] as const,
  deliveries: (societyId: string | null, r: ReportRange) => ['reports', societyId, 'deliveries', r] as const,
  complaints: (societyId: string | null, r: ReportRange) => ['reports', societyId, 'complaints', r] as const,
  audit: (societyId: string | null, q: AuditQuery, platformWide: boolean) =>
    ['audit', platformWide ? 'platform' : societyId, q] as const,
}

export function useAdminDashboard() {
  const societyId = useSocietyStore((s) => s.societyId)
  return useQuery({
    queryKey: reportKeys.dashboard(societyId),
    queryFn: ({ signal }) => reportsApi.dashboard(undefined, signal),
    enabled: !!societyId,
    refetchInterval: POLL.dashboard,
  })
}

/** `range.societyId` lets a super admin read another society's report without switching context. */
export function useVisitorReport(range: ReportRange, enabled = true) {
  const societyId = useSocietyStore((s) => s.societyId)
  const scope = range.societyId ?? societyId
  return useQuery({
    queryKey: reportKeys.visitors(scope, range),
    queryFn: ({ signal }) => reportsApi.visitors(range, signal),
    enabled: !!scope && enabled,
    placeholderData: keepPreviousData,
  })
}

export function useDeliveryReport(range: ReportRange, enabled = true) {
  const societyId = useSocietyStore((s) => s.societyId)
  const scope = range.societyId ?? societyId
  return useQuery({
    queryKey: reportKeys.deliveries(scope, range),
    queryFn: ({ signal }) => reportsApi.deliveries(range, signal),
    enabled: !!scope && enabled,
    placeholderData: keepPreviousData,
  })
}

export function useComplaintReport(range: ReportRange, enabled = true) {
  const societyId = useSocietyStore((s) => s.societyId)
  const scope = range.societyId ?? societyId
  return useQuery({
    queryKey: reportKeys.complaints(scope, range),
    queryFn: ({ signal }) => reportsApi.complaints(range, signal),
    enabled: !!scope && enabled,
    placeholderData: keepPreviousData,
  })
}

export function useAuditLogs(query: AuditQuery, options: { platformWide?: boolean; enabled?: boolean } = {}) {
  const societyId = useSocietyStore((s) => s.societyId)
  const platformWide = !!options.platformWide
  return useQuery({
    queryKey: reportKeys.audit(societyId, query, platformWide),
    queryFn: ({ signal }) => reportsApi.audit(query, { platformWide, signal }),
    enabled: (platformWide || !!societyId) && options.enabled !== false,
    placeholderData: keepPreviousData,
  })
}
