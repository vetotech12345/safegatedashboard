import { useQuery } from '@tanstack/react-query'
import { Activity, CircleParking, Download, HandCoins, IndianRupee, KeyRound, LayoutGrid, Printer, SquareParking, UserRoundCheck } from 'lucide-react'
import { useMemo } from 'react'
import { BarList, Meter } from '@/components/charts/BarList'
import { ChartCard } from '@/components/charts/ChartCard'
import { TrendChart } from '@/components/charts/TrendChart'
import { StatCard } from '@/components/feedback/StatCard'
import { InlineAlert, NotAvailable } from '@/components/feedback/States'
import { PageHeader } from '@/components/layout/PageHeader'
import { FilterSelect, TableToolbar } from '@/components/tables/TableToolbar'
import { ExportButton } from '@/components/tables/ExportButton'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { DateRangeFilter } from '@/features/reports/components/DateRangeFilter'
import { useRangeFromFilters } from '@/features/reports/dateRange'
import { useListParams } from '@/hooks/useListParams'
import { useSocietyStore } from '@/store/societyStore'
import { downloadCsv } from '@/utils/csv'
import { formatNumber, formatShortDay, toLocalDateString } from '@/utils/format'
import { MoneyStatCard, MoneyText } from '../components/ParkingBits'
import { SessionsTable } from '../components/Tables'
import { parkingApi } from '../api'
import { parkingKeys, useOccupancy, useParkingOverview, usePaymentCounts, useRevenueReport, useSessionsReport, useVisitorRequestCounts } from '../hooks'
import { PARKING_USAGE_LABELS, PAYMENT_METHOD_LABELS, PAYMENT_PURPOSE_LABELS, PAYMENT_STATUS_LABELS, REQUEST_STATUS_LABELS, SESSION_STATUS_LABELS, VEHICLE_CATEGORY_LABELS } from '../labels'
import { formatMoney } from '../money'
import { localDateRangeToInstants } from '../time'
import type { AmountCount, ParkingSession, PaymentStatus, RequestStatus, SessionStatus, VehicleCategory } from '../types'

const ENTRY_PAGES = 10
const ENTRY_PAGE_SIZE = 100

/**
 * Entries per day for the charts. The sessions report has no daily series (MISSING_PARKING_BACKEND_APIS MP-10), so
 * up to 1,000 sessions of the range are loaded and counted per local day; `complete` says whether that was all.
 */
function useEntrySeries(from: string, to: string) {
  const societyId = useSocietyStore((s) => s.societyId)
  return useQuery({
    queryKey: parkingKeys.scope(societyId, 'entry-series', from, to),
    enabled: !!societyId,
    queryFn: async ({ signal }) => {
      const range = localDateRangeToInstants(from, to)
      const sessions: ParkingSession[] = []
      let total = 0
      for (let page = 0; page < ENTRY_PAGES; page++) {
        const result = await parkingApi.sessions({ scope: 'HISTORY', from: range.from, to: range.to, page, size: ENTRY_PAGE_SIZE }, signal)
        sessions.push(...result.content)
        total = result.totalElements
        if (result.last) break
      }
      const byDay = new Map<string, number>()
      const [fy, fm, fd] = from.split('-').map(Number)
      for (let d = new Date(fy, fm - 1, fd); toLocalDateString(d) <= to; d.setDate(d.getDate() + 1)) byDay.set(toLocalDateString(d), 0)
      for (const s of sessions) {
        const day = toLocalDateString(new Date(s.entryAt))
        if (byDay.has(day)) byDay.set(day, (byDay.get(day) ?? 0) + 1)
      }
      return { daily: [...byDay.entries()].map(([date, total]) => ({ date, total })), loaded: sessions.length, total, complete: sessions.length >= total }
    },
  })
}

function toWeeks(daily: { date: string; total: number }[]) {
  const weeks: { label: string; value: number }[] = []
  for (let end = daily.length; end > 0; end -= 7) {
    const slice = daily.slice(Math.max(0, end - 7), end)
    weeks.unshift({ label: formatShortDay(slice[0].date), value: slice.reduce((s, d) => s + d.total, 0) })
  }
  return weeks
}

/** Horizontal bars for server amounts (label, formatted amount, count). Bar width = share of the largest amount. */
function AmountBars({ items, labels }: { items: AmountCount[]; labels: Record<string, string> }) {
  const max = Math.max(0, ...items.map((i) => Number(i.amount.amount)))
  if (!items.length || max === 0) return <p className="py-10 text-center text-sm text-muted-foreground">No confirmed payments in this period.</p>
  return (
    <ul className="space-y-3">
      {items.map((i) => (
        <li key={i.key} title={`${labels[i.key] ?? i.key}: ${formatMoney(i.amount)} (${i.count})`}>
          <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
            <span className="truncate text-foreground">{labels[i.key] ?? i.key}</span>
            <span className="shrink-0">
              <MoneyText value={i.amount} className="font-semibold text-heading" />
              <span className="tabular ml-1.5 text-xs text-muted-foreground">{formatNumber(i.count)}×</span>
            </span>
          </div>
          <div className="h-2 w-full rounded-full bg-surface-muted" aria-hidden>
            <div className="h-2 rounded-full bg-chart-1" style={{ width: `${Math.max(2, (Number(i.amount.amount) / max) * 100)}%` }} />
          </div>
        </li>
      ))}
    </ul>
  )
}

const PAYMENT_STATUSES: PaymentStatus[] = ['PAID', 'PENDING', 'FAILED', 'REFUNDED', 'WAIVED']
const REQUEST_STATUSES: RequestStatus[] = ['PENDING', 'APPROVED', 'REJECTED', 'EXPIRED', 'CANCELLED']

export function ParkingReportsPage() {
  const list = useListParams()
  const { preset, range } = useRangeFromFilters(list.filters)
  const instants = localDateRangeToInstants(range.from, range.to)
  const overview = useParkingOverview()
  const occupancy = useOccupancy()
  const sessionsReport = useSessionsReport({ from: range.from, to: range.to, category: list.filters.category as VehicleCategory | undefined, status: list.filters.status as SessionStatus | undefined, page: list.page, size: list.size })
  const revenue = useRevenueReport({ from: range.from, to: range.to })
  const entries = useEntrySeries(range.from, range.to)
  const paymentCounts = usePaymentCounts(PAYMENT_STATUSES, instants)
  const visitorCounts = useVisitorRequestCounts(REQUEST_STATUSES)
  const o = overview.data
  const sr = sessionsReport.data
  const rv = revenue.data

  const daily = useMemo(() => (entries.data?.daily ?? []).map((d) => ({ label: formatShortDay(d.date), value: d.total })), [entries.data])
  const weekly = useMemo(() => toWeeks(entries.data?.daily ?? []), [entries.data])
  const monthlyRevenue = useMemo(() => (rv?.monthly ?? []).map((m) => ({ label: m.key, value: Number(m.amount.amount) })), [rv])
  const dailyRevenue = useMemo(() => (rv?.daily ?? []).map((m) => ({ label: formatShortDay(m.key), value: Number(m.amount.amount) })), [rv])
  const categories = useMemo(() => Object.entries(sr?.byCategory ?? {}).map(([key, value]) => ({ key, label: VEHICLE_CATEGORY_LABELS[key] ?? key, value })), [sr])
  const paymentStatusItems = PAYMENT_STATUSES.map((status, i) => ({ key: status, label: PAYMENT_STATUS_LABELS[status], value: paymentCounts[i]?.data ?? 0, to: `/society/parking/payments?view=${status === 'PAID' ? 'paid' : status.toLowerCase()}` }))
  const visitorItems = REQUEST_STATUSES.map((status, i) => ({ key: status, label: REQUEST_STATUS_LABELS[status], value: visitorCounts[i]?.data ?? 0 }))
  const currency = rv?.currency ?? 'INR'

  const exportSummary = () => {
    const rows: { metric: string; value: string | number }[] = [
      { metric: 'Range', value: `${range.from} to ${range.to}` },
      { metric: 'Total slots (now)', value: o?.slots.total ?? '' },
      { metric: 'Available slots (now)', value: o?.slots.available ?? '' },
      { metric: 'Allocated slots (now)', value: o?.slots.allocated ?? '' },
      { metric: 'Occupied slots (now)', value: o?.slots.occupied ?? '' },
      { metric: 'Registered vehicles', value: o?.registeredVehicles ?? '' },
      { metric: 'Vehicles inside (now)', value: o?.vehiclesInside ?? '' },
      { metric: 'Sessions in range', value: sr?.totalSessions ?? '' },
      ...Object.entries(sr?.byCategory ?? {}).map(([k, v]) => ({ metric: `Sessions · ${VEHICLE_CATEGORY_LABELS[k] ?? k}`, value: v })),
      { metric: 'Paid sessions in range', value: sr?.paidSessions ?? '' },
      { metric: 'Overstays in range', value: sr?.overstays ?? '' },
      { metric: 'Emergency overrides in range', value: sr?.overrideEntries ?? '' },
      { metric: 'Average stay (minutes)', value: sr?.averageDurationMinutes ?? '' },
      { metric: `Collected (${currency})`, value: rv?.collected.amount ?? '' },
      { metric: `Refunded (${currency})`, value: rv?.refunded.amount ?? '' },
      { metric: `Net revenue (${currency})`, value: rv?.net.amount ?? '' },
      { metric: `Waived (${currency})`, value: rv?.waived.amount ?? '' },
      { metric: `Pending (${currency})`, value: rv?.pendingAmount.amount ?? '' },
      ...(entries.data?.daily ?? []).map((d) => ({ metric: `Entries ${d.date}`, value: d.total })),
      ...(rv?.daily ?? []).map((d) => ({ metric: `Collected ${d.key} (${currency})`, value: d.amount.amount })),
    ]
    downloadCsv(`parking-report-${range.from}-to-${range.to}`, rows, [
      { header: 'Metric', value: (r) => r.metric },
      { header: 'Value', value: (r) => r.value },
    ])
  }

  return (
    <>
      <PageHeader
        title="Parking reports"
        description="Occupancy, usage and revenue from the server's parking reports. Revenue counts confirmed payments only."
        actions={
          <>
            <Button variant="outline" onClick={() => window.print()}><Printer /> Print / save as PDF</Button>
            <ExportButton variant="outline" onClick={exportSummary} disabled={!sr || !rv}><Download /> Export CSV</ExportButton>
          </>
        }
      />
      <TableToolbar>
        <DateRangeFilter preset={preset} range={range} onChange={(p, r) => list.setFilters({ range: p, from: p === 'custom' ? r.from : undefined, to: p === 'custom' ? r.to : undefined })} />
      </TableToolbar>
      <NotAvailable title="Area, vehicle type and payment status filters" className="no-print mb-4">The report endpoints filter by date (and sessions by category and status) only (MISSING_PARKING_BACKEND_APIS MP-12). Area figures are shown per area below.</NotAvailable>

      <section aria-label="Parking report summary" className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-5">
        <StatCard label="Total slots" value={o?.slots.total} icon={SquareParking} loading={overview.isLoading} hint="Now" />
        <StatCard label="Available slots" value={o?.slots.available} icon={CircleParking} tone="success" loading={overview.isLoading} hint="Now" />
        <StatCard label="Allocated slots" value={o?.slots.allocated} icon={KeyRound} tone="accent" loading={overview.isLoading} hint="Now" />
        <StatCard label="Physically occupied" value={o?.slots.occupied} icon={LayoutGrid} tone="primary" loading={overview.isLoading} hint="Now" />
        <StatCard label="Registered vehicles" value={o?.registeredVehicles} icon={Activity} loading={overview.isLoading} hint={o ? `${o.pendingVehicles} pending approval` : undefined} />
        <StatCard label="Active sessions" value={o?.vehiclesInside} icon={Activity} tone="primary" loading={overview.isLoading} hint="Vehicles inside now" />
        <StatCard label="Visitor parking" value={sr?.byCategory.VISITOR} icon={UserRoundCheck} tone="accent" loading={sessionsReport.isLoading} hint="Visitor sessions in range" />
        <StatCard label="Paid sessions" value={sr?.paidSessions} icon={HandCoins} tone="warning" loading={sessionsReport.isLoading} hint="In range" />
        <MoneyStatCard label="Confirmed revenue" value={rv?.net} icon={IndianRupee} loading={revenue.isLoading} hint={rv ? `${formatMoney(rv.collected)} collected − ${formatMoney(rv.refunded)} refunded` : undefined} />
        <MoneyStatCard label="Pending payments" value={rv?.pendingAmount} icon={HandCoins} tone="warning" loading={revenue.isLoading} hint={rv ? `${rv.pendingCount} not confirmed · not revenue` : undefined} />
      </section>

      {entries.data && !entries.data.complete && (
        <InlineAlert tone="warning" className="mt-4" title="Entry charts use part of the range">
          {formatNumber(entries.data.loaded)} of {formatNumber(entries.data.total)} sessions were counted. Choose a shorter range for complete daily figures (a daily series is missing from the backend report, MP-10).
        </InlineAlert>
      )}

      <section className="mt-6 grid gap-4 xl:grid-cols-3">
        <ChartCard className="xl:col-span-2" title="Daily vehicle entries" description={`Entries per day, ${range.from} to ${range.to}`} isLoading={entries.isLoading} isFetching={entries.isFetching} error={entries.error} onRetry={() => entries.refetch()} table={{ columns: ['Day', 'Entries'], rows: daily.map((d) => [d.label, d.value]) }}>
          <TrendChart data={daily} valueLabel="entries" />
        </ChartCard>
        <ChartCard title="Weekly parking usage" description="Entries per 7 days (week starting)" isLoading={entries.isLoading} error={entries.error} onRetry={() => entries.refetch()} table={{ columns: ['Week starting', 'Entries'], rows: weekly.map((d) => [d.label, d.value]) }}>
          <TrendChart data={weekly} kind="column" valueLabel="entries" slot={2} />
        </ChartCard>
        <ChartCard title="Monthly parking revenue" description={`Confirmed collections per month (${currency})`} isLoading={revenue.isLoading} error={revenue.error} onRetry={() => revenue.refetch()} table={{ columns: ['Month', 'Collected', 'Payments'], rows: (rv?.monthly ?? []).map((m) => [m.key, formatMoney(m.amount), m.count]) }}>
          <TrendChart data={monthlyRevenue} kind="column" valueLabel={`${currency} collected`} slot={3} yAxisWidth={60} emptyText="No confirmed payments in this period." />
        </ChartCard>
        <ChartCard className="xl:col-span-2" title="Daily revenue" description={`Confirmed collections per day (${currency})`} isLoading={revenue.isLoading} error={revenue.error} onRetry={() => revenue.refetch()} table={{ columns: ['Day', 'Collected', 'Payments'], rows: (rv?.daily ?? []).map((m) => [m.key, formatMoney(m.amount), m.count]) }}>
          <TrendChart data={dailyRevenue} valueLabel={`${currency} collected`} slot={3} yAxisWidth={60} emptyText="No confirmed payments in this period." />
        </ChartCard>
        <ChartCard title="Vehicle category distribution" description="Sessions that entered in the range, by category" isLoading={sessionsReport.isLoading} error={sessionsReport.error} onRetry={() => sessionsReport.refetch()} table={{ columns: ['Category', 'Sessions'], rows: categories.map((c) => [c.label, c.value]) }}>
          <BarList items={categories} emptyText="No sessions in this period." />
        </ChartCard>
        <ChartCard title="Payment status distribution" description="Payments recorded in the range, by status" isLoading={paymentCounts.some((p) => p.isLoading)} table={{ columns: ['Status', 'Payments'], rows: paymentStatusItems.map((p) => [p.label, p.value]) }}>
          <BarList items={paymentStatusItems} sort={false} emptyText="No payments in this period." />
        </ChartCard>
        <ChartCard title="Visitor parking activity" description="Visitor parking bookings by status (all time; the backend has no date filter for them)" isLoading={visitorCounts.some((v) => v.isLoading)} table={{ columns: ['Status', 'Bookings'], rows: visitorItems.map((v) => [v.label, v.value]) }}>
          <BarList items={visitorItems} sort={false} emptyText="No visitor parking bookings yet." />
          <p className="mt-3 text-xs text-muted-foreground">{sr ? `${formatNumber(sr.byCategory.VISITOR ?? 0)} visitor vehicles entered in the range.` : ''}</p>
        </ChartCard>
        <ChartCard title="Revenue by payment method" description="Confirmed collections in the range" isLoading={revenue.isLoading} error={revenue.error} onRetry={() => revenue.refetch()} table={{ columns: ['Method', 'Collected', 'Payments'], rows: (rv?.byMethod ?? []).map((m) => [PAYMENT_METHOD_LABELS[m.key] ?? m.key, formatMoney(m.amount), m.count]) }}>
          <AmountBars items={rv?.byMethod ?? []} labels={PAYMENT_METHOD_LABELS} />
        </ChartCard>
        <ChartCard title="Revenue by purpose" description="Sessions vs monthly permits" isLoading={revenue.isLoading} error={revenue.error} onRetry={() => revenue.refetch()} table={{ columns: ['Purpose', 'Collected', 'Payments'], rows: (rv?.byPurpose ?? []).map((m) => [PAYMENT_PURPOSE_LABELS[m.key] ?? m.key, formatMoney(m.amount), m.count]) }}>
          <AmountBars items={rv?.byPurpose ?? []} labels={PAYMENT_PURPOSE_LABELS} />
        </ChartCard>
      </section>

      <section className="mt-6 grid gap-4 xl:grid-cols-3">
        <ChartCard className="xl:col-span-2" title="Parking area utilisation" description="Live: vehicles parked against in-service slots" isLoading={occupancy.isLoading} error={occupancy.error} onRetry={() => occupancy.refetch()} table={{ columns: ['Area', 'Occupied', 'In service', 'Allocated', 'Occupancy %'], rows: (occupancy.data?.areas ?? []).map((a) => [a.area.name, a.slots.occupied, a.slots.inService, a.slots.allocated, `${a.occupancyPercent}%`]) }} height={200}>
          <div className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
            {(occupancy.data?.areas ?? []).map((a) => (
              <Meter key={a.area.id} label={`${a.area.name}${a.active ? '' : ' (inactive)'}`} value={a.slots.occupied} total={a.slots.inService} hint={`${a.occupancyPercent}% · ${a.slots.allocated} allocated · ${PARKING_USAGE_LABELS[a.usage]}`} />
            ))}
          </div>
        </ChartCard>
        <Card>
          <CardHeader>
            <div className="min-w-0">
              <CardTitle>Parking occupancy trend</CardTitle>
              <CardDescription>Occupancy over time</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            <NotAvailable title="Not available from the backend yet">Occupancy is reported live only; there are no historical snapshots (MISSING_PARKING_BACKEND_APIS MP-11).</NotAvailable>
            {sr && (
              <dl className="grid grid-cols-2 gap-3 text-sm">
                <div><dt className="text-xs text-muted-foreground">Average stay</dt><dd className="tabular font-semibold text-heading">{formatNumber(sr.averageDurationMinutes)} min</dd></div>
                <div><dt className="text-xs text-muted-foreground">Overstays</dt><dd className="tabular font-semibold text-heading">{formatNumber(sr.overstays)}</dd></div>
                <div><dt className="text-xs text-muted-foreground">Emergency overrides</dt><dd className="tabular font-semibold text-heading">{formatNumber(sr.overrideEntries)}</dd></div>
                <div><dt className="text-xs text-muted-foreground">Waived</dt><dd className="font-semibold text-heading"><MoneyText value={rv?.waived} /></dd></div>
              </dl>
            )}
          </CardContent>
        </Card>
      </section>

      <section className="mt-6" aria-label="Sessions in the range">
        <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-base font-semibold text-heading">Vehicle entry / exit report <span className="font-normal text-muted-foreground">· {formatNumber(sr?.totalSessions)} sessions entered in the range</span></h2>
          <div className="grid grid-cols-1 gap-2 sm:flex">
            <FilterSelect label="Category" value={list.filters.category} onChange={(v) => list.setFilter('category', v)} options={Object.entries(VEHICLE_CATEGORY_LABELS).map(([value, label]) => ({ value, label }))} />
            <FilterSelect label="Status" value={list.filters.status} onChange={(v) => list.setFilter('status', v)} options={(['ACTIVE', 'COMPLETED', 'CANCELLED'] as const).map((s) => ({ value: s, label: SESSION_STATUS_LABELS[s] }))} />
          </div>
        </div>
        <SessionsTable
          query={{ data: sr?.sessions, isLoading: sessionsReport.isLoading, isFetching: sessionsReport.isFetching, error: sessionsReport.error, refetch: sessionsReport.refetch }}
          onPageChange={list.setPage}
          onSizeChange={list.setSize}
          filtered={!!(list.filters.category || list.filters.status)}
          emptyTitle="No sessions in this period"
          caption="Sessions in the report range"
        />
      </section>
    </>
  )
}
