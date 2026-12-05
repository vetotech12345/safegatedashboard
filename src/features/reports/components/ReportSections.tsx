import { Download } from 'lucide-react'
import { BarList } from '@/components/charts/BarList'
import { ChartCard } from '@/components/charts/ChartCard'
import { TrendChart } from '@/components/charts/TrendChart'
import { ErrorState } from '@/components/feedback/States'
import { ExportButton } from '@/components/tables/ExportButton'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import {
  COMPLAINT_CATEGORY_LABELS,
  COMPLAINT_STATUS_LABELS,
  DELIVERY_CATEGORY_LABELS,
  DELIVERY_STATUS_LABELS,
  VISITOR_STATUS_LABELS,
  VISITOR_TYPE_LABELS,
  labelOf,
} from '@/types/labels'
import { downloadCsv } from '@/utils/csv'
import { formatNumber, formatShortDay } from '@/utils/format'
import { useComplaintReport, useDeliveryReport, useVisitorReport } from '../hooks'
import type { DailyCount, ReportRange } from '../types'

function SummaryTiles({ items, loading }: { items: { label: string; value: number | string | null | undefined; hint?: string }[]; loading?: boolean }) {
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {items.map((i) => (
        <Card key={i.label} className="p-4">
          <p className="text-sm text-muted-foreground">{i.label}</p>
          {loading ? <Skeleton className="mt-2 h-7 w-16" /> : <p className="mt-1 text-2xl font-semibold text-heading">{typeof i.value === 'number' ? formatNumber(i.value) : (i.value ?? '—')}</p>}
          {i.hint && <p className="mt-0.5 text-xs text-muted-foreground">{i.hint}</p>}
        </Card>
      ))}
    </div>
  )
}

const toBars = (map: Record<string, number> | undefined, labels: Record<string, string>) =>
  Object.entries(map ?? {}).map(([key, value]) => ({ key, label: labelOf(labels, key), value }))

const toTrend = (daily: DailyCount[] | undefined) => (daily ?? []).map((d) => ({ label: formatShortDay(d.date), value: d.total }))

function dailyCsv(name: string, range: ReportRange, daily: DailyCount[], labels: Record<string, string>) {
  const keys = [...new Set(daily.flatMap((d) => Object.keys(d.breakdown)))]
  downloadCsv(`${name}-${range.from}-to-${range.to}`, daily, [
    { header: 'Date', value: (d) => d.date },
    { header: 'Total', value: (d) => d.total },
    ...keys.map((k) => ({ header: labelOf(labels, k), value: (d: DailyCount) => d.breakdown[k] ?? 0 })),
  ])
}

export function VisitorReportSection({ range }: { range: ReportRange }) {
  const report = useVisitorReport(range)
  const r = report.data
  if (report.error) return <Card><ErrorState error={report.error} onRetry={() => report.refetch()} /></Card>
  const trend = toTrend(r?.daily)
  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <ExportButton variant="outline" size="sm" disabled={!r} onClick={() => r && dailyCsv('visitor-report', range, r.daily, VISITOR_STATUS_LABELS)}><Download /> Export CSV</ExportButton>
      </div>
      <SummaryTiles
        loading={report.isLoading}
        items={[
          { label: 'Visitors', value: r?.total },
          { label: 'Entered', value: r?.entered, hint: r?.total ? `${Math.round((r.entered / r.total) * 100)}% of requests` : undefined },
          { label: 'Rejected', value: r?.rejected },
          { label: 'Invited (pre-approved)', value: r?.invited },
        ]}
      />
      <ChartCard title="Visitors per day" isLoading={report.isLoading} isFetching={report.isFetching} table={{ columns: ['Day', 'Visitors'], rows: trend.map((t) => [t.label, t.value]) }}>
        <TrendChart data={trend} valueLabel="visitors" />
      </ChartCard>
      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard title="By visitor type" isLoading={report.isLoading} height={180} table={{ columns: ['Type', 'Visitors'], rows: toBars(r?.byType, VISITOR_TYPE_LABELS).map((b) => [b.label, b.value]) }}>
          <BarList items={toBars(r?.byType, VISITOR_TYPE_LABELS)} />
        </ChartCard>
        <ChartCard title="By status" isLoading={report.isLoading} height={180} table={{ columns: ['Status', 'Visitors'], rows: toBars(r?.byStatus, VISITOR_STATUS_LABELS).map((b) => [b.label, b.value]) }}>
          <BarList items={toBars(r?.byStatus, VISITOR_STATUS_LABELS)} />
        </ChartCard>
      </div>
    </div>
  )
}

export function DeliveryReportSection({ range }: { range: ReportRange }) {
  const report = useDeliveryReport(range)
  const r = report.data
  if (report.error) return <Card><ErrorState error={report.error} onRetry={() => report.refetch()} /></Card>
  const trend = toTrend(r?.daily)
  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <ExportButton variant="outline" size="sm" disabled={!r} onClick={() => r && dailyCsv('delivery-report', range, r.daily, DELIVERY_CATEGORY_LABELS)}><Download /> Export CSV</ExportButton>
      </div>
      <SummaryTiles
        loading={report.isLoading}
        items={[
          { label: 'Deliveries', value: r?.total },
          { label: 'Entered', value: r?.entered },
          { label: 'Left at gate', value: r?.leftAtGate },
          { label: 'Rejected', value: r?.rejected },
        ]}
      />
      <ChartCard title="Deliveries per day" isLoading={report.isLoading} isFetching={report.isFetching} table={{ columns: ['Day', 'Deliveries'], rows: trend.map((t) => [t.label, t.value]) }}>
        <TrendChart data={trend} kind="column" valueLabel="deliveries" />
      </ChartCard>
      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard title="By category" isLoading={report.isLoading} height={180} table={{ columns: ['Category', 'Deliveries'], rows: toBars(r?.byCategory, DELIVERY_CATEGORY_LABELS).map((b) => [b.label, b.value]) }}>
          <BarList items={toBars(r?.byCategory, DELIVERY_CATEGORY_LABELS)} />
        </ChartCard>
        <ChartCard title="By status" isLoading={report.isLoading} height={180} table={{ columns: ['Status', 'Deliveries'], rows: toBars(r?.byStatus, DELIVERY_STATUS_LABELS).map((b) => [b.label, b.value]) }}>
          <BarList items={toBars(r?.byStatus, DELIVERY_STATUS_LABELS)} />
        </ChartCard>
      </div>
    </div>
  )
}

export function ComplaintReportSection({ range }: { range: ReportRange }) {
  const report = useComplaintReport(range)
  const r = report.data
  if (report.error) return <Card><ErrorState error={report.error} onRetry={() => report.refetch()} /></Card>
  const trend = toTrend(r?.daily)
  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <ExportButton variant="outline" size="sm" disabled={!r} onClick={() => r && dailyCsv('complaint-report', range, r.daily, COMPLAINT_STATUS_LABELS)}><Download /> Export CSV</ExportButton>
      </div>
      <SummaryTiles
        loading={report.isLoading}
        items={[
          { label: 'Raised', value: r?.raised },
          { label: 'Resolved', value: r?.resolved },
          { label: 'Average resolution', value: r?.averageResolutionHours != null ? `${r.averageResolutionHours} h` : '—' },
          { label: 'Open now', value: r?.currentlyOpen, hint: 'Open or in progress, any date' },
        ]}
      />
      <ChartCard title="Complaints raised per day" isLoading={report.isLoading} isFetching={report.isFetching} table={{ columns: ['Day', 'Raised'], rows: trend.map((t) => [t.label, t.value]) }}>
        <TrendChart data={trend} kind="column" valueLabel="complaints" />
      </ChartCard>
      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard title="By category" isLoading={report.isLoading} height={180} table={{ columns: ['Category', 'Complaints'], rows: toBars(r?.byCategory, COMPLAINT_CATEGORY_LABELS).map((b) => [b.label, b.value]) }}>
          <BarList items={toBars(r?.byCategory, COMPLAINT_CATEGORY_LABELS)} />
        </ChartCard>
        <ChartCard title="By current status" isLoading={report.isLoading} height={180} table={{ columns: ['Status', 'Complaints'], rows: toBars(r?.byStatus, COMPLAINT_STATUS_LABELS).map((b) => [b.label, b.value]) }}>
          <BarList items={toBars(r?.byStatus, COMPLAINT_STATUS_LABELS)} />
        </ChartCard>
      </div>
    </div>
  )
}
