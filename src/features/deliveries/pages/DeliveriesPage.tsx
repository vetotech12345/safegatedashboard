import { BarChart3, Download, Package } from 'lucide-react'
import { useMemo } from 'react'
import { Link, useNavigate } from 'react-router'
import { StatusBadge } from '@/components/feedback/StatusBadge'
import { PageHeader } from '@/components/layout/PageHeader'
import { columnHelper, type Columns } from '@/components/tables/columns'
import { DataTable } from '@/components/tables/DataTable'
import { SearchInput, TableToolbar } from '@/components/tables/TableToolbar'
import { Badge } from '@/components/ui/badge'
import { ExportButton } from '@/components/tables/ExportButton'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { FlatPicker } from '@/features/flats/components/FlatPicker'
import { LiveIndicator } from '@/features/visitors/components/VisitorBits'
import { useListParams } from '@/hooks/useListParams'
import { POLL } from '@/services/queryClient'
import { APPROVAL_STATUS_LABELS, DELIVERY_CATEGORY_LABELS, MOVEMENT_STATUS_LABELS, labelOf } from '@/types/labels'
import { downloadCsv } from '@/utils/csv'
import { formatDateTime, localDateToIso, maskMobile, startOfTodayIso } from '@/utils/format'
import { useDeliveries } from '../hooks'
import type { Delivery, DeliveryListQuery } from '../types'

const VIEWS = [
  { id: 'all', label: 'All deliveries' },
  { id: 'today', label: 'Today' },
  { id: 'pending', label: 'Pending approval' },
  { id: 'active', label: 'At the gate / inside' },
] as const
type ViewId = (typeof VIEWS)[number]['id']

function queryFor(view: ViewId): DeliveryListQuery {
  if (view === 'today') return { scope: 'HISTORY', from: startOfTodayIso() }
  if (view === 'pending') return { scope: 'PENDING' }
  if (view === 'active') return { scope: 'ACTIVE' }
  return { scope: 'HISTORY' }
}

const col = columnHelper<Delivery>()

export function DeliveryApproval({ delivery }: { delivery: Delivery }) {
  if (!delivery.requiresApproval && delivery.approvalStatus === 'APPROVED') return <Badge tone="success" dot>Auto-approved</Badge>
  return <StatusBadge status={delivery.approvalStatus} labels={APPROVAL_STATUS_LABELS} />
}

export function DeliveriesPage() {
  const list = useListParams()
  const navigate = useNavigate()
  const view = (VIEWS.some((v) => v.id === list.filters.view) ? list.filters.view : 'all') as ViewId
  const base = queryFor(view)
  const deliveries = useDeliveries({
    ...base,
    q: list.q || undefined,
    flatId: list.filters.flatId,
    from: base.from ?? (list.filters.from ? localDateToIso(list.filters.from) : undefined),
    page: list.page,
    size: list.size,
  })

  const columns = useMemo<Columns<Delivery>>(
    () => [
      col.accessor('company', {
        header: 'Delivery',
        cell: ({ row }) => (
          <div className="flex items-center gap-3">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent"><Package className="size-4" /></span>
            <div className="min-w-0">
              <Link to={`/society/deliveries/${row.original.id}`} className="block truncate font-medium text-heading hover:underline">{row.original.company}</Link>
              <span className="text-xs text-muted-foreground">{labelOf(DELIVERY_CATEGORY_LABELS, row.original.category)} · {row.original.packageCount} pkg</span>
            </div>
          </div>
        ),
      }),
      col.accessor('agentName', {
        header: 'Agent',
        meta: { hideOnTablet: true },
        cell: ({ row }) => (
          <span>
            {row.original.agentName ?? '—'}
            <span className="tabular block text-xs text-muted-foreground">{maskMobile(row.original.agentMobile)}</span>
          </span>
        ),
      }),
      col.accessor((d) => d.flat.label, { id: 'flat', header: 'Flat', cell: ({ getValue }) => <span className="whitespace-nowrap font-medium text-heading">{getValue()}</span> }),
      col.accessor((d) => d.gate?.name ?? null, { id: 'gate', header: 'Gate', meta: { hideOnTablet: true }, cell: ({ getValue }) => getValue() ?? '—' }),
      col.accessor('requestedAt', { header: 'Arrived', cell: ({ getValue }) => formatDateTime(getValue()) }),
      col.display({ id: 'approval', header: 'Approval', cell: ({ row }) => <DeliveryApproval delivery={row.original} /> }),
      col.display({ id: 'movement', header: 'Entry / exit', cell: ({ row }) => <StatusBadge status={row.original.movementStatus} labels={MOVEMENT_STATUS_LABELS} /> }),
    ],
    [],
  )

  return (
    <>
      <PageHeader
        title="Deliveries"
        description={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            Recorded by guards at the gate; residents approve when the category needs it. Read-only.
            <LiveIndicator updatedAt={deliveries.dataUpdatedAt} intervalSeconds={POLL.visitors / 1000} />
          </span>
        }
        actions={
          <Button variant="outline" asChild>
            <Link to="/society/reports?tab=deliveries"><BarChart3 /> Delivery report</Link>
          </Button>
        }
      />
      <Tabs value={view} onValueChange={(v) => list.setFilters({ view: v === 'all' ? undefined : v, from: undefined })}>
        <TabsList className="mb-4">
          {VIEWS.map((v) => <TabsTrigger key={v.id} value={v.id}>{v.label}</TabsTrigger>)}
        </TabsList>
      </Tabs>
      <TableToolbar
        showReset={!!(list.q || list.filters.flatId || list.filters.from)}
        onReset={() => list.setFilters({ q: undefined, flatId: undefined, from: undefined })}
        actions={
          <ExportButton variant="outline" size="sm" disabled={!deliveries.data?.content.length} onClick={() =>
            downloadCsv(`deliveries-${view}`, deliveries.data?.content ?? [], [
              { header: 'Company', value: (d) => d.company },
              { header: 'Category', value: (d) => d.category },
              { header: 'Flat', value: (d) => d.flat.label },
              { header: 'Gate', value: (d) => d.gate?.name },
              { header: 'Arrived', value: (d) => d.requestedAt },
              { header: 'Approval status', value: (d) => d.approvalStatus },
              { header: 'Movement status', value: (d) => d.movementStatus },
              { header: 'Entry', value: (d) => d.entryAt },
              { header: 'Exit', value: (d) => d.exitAt },
            ])
          }>
            <Download /> Export page
          </ExportButton>
        }
      >
        <SearchInput value={list.q} onChange={list.setQ} placeholder="Search company, agent or flat…" />
        <div className="w-full sm:w-44"><FlatPicker value={list.filters.flatId} onChange={(id) => list.setFilter('flatId', id)} /></div>
        {view !== 'today' && (
          <Input type="date" aria-label="Arrived on or after" title="Arrived on or after" className="w-full sm:w-40" value={list.filters.from ?? ''} onChange={(e) => list.setFilter('from', e.target.value || undefined)} />
        )}
      </TableToolbar>
      <DataTable
        caption="Deliveries"
        columns={columns}
        data={deliveries.data?.content}
        getRowId={(d) => d.id}
        isLoading={deliveries.isLoading}
        isFetching={deliveries.isFetching}
        error={deliveries.error}
        onRetry={() => deliveries.refetch()}
        filtered={!!(list.q || list.filters.flatId || list.filters.from)}
        emptyTitle={view === 'pending' ? 'No deliveries waiting for approval' : 'No deliveries'}
        onRowClick={(d) => navigate(`/society/deliveries/${d.id}`)}
        renderCard={(d) => (
          <div>
            <p className="font-medium text-heading">{d.company} <span className="font-normal text-muted-foreground">· {labelOf(DELIVERY_CATEGORY_LABELS, d.category)}</span></p>
            <p className="text-xs text-muted-foreground">{d.flat.label} · {formatDateTime(d.requestedAt)}</p>
            <div className="mt-2 flex flex-wrap gap-1.5"><DeliveryApproval delivery={d} /><StatusBadge status={d.movementStatus} labels={MOVEMENT_STATUS_LABELS} /></div>
          </div>
        )}
        pagination={deliveries.data && { page: deliveries.data.number, size: deliveries.data.size, totalElements: deliveries.data.totalElements, totalPages: deliveries.data.totalPages, onPageChange: list.setPage, onSizeChange: list.setSize }}
      />
    </>
  )
}
