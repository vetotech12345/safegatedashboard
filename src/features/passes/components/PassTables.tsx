import { useMemo } from 'react'
import { InlineAlert } from '@/components/feedback/States'
import { StatusBadge } from '@/components/feedback/StatusBadge'
import { columnHelper, type Columns } from '@/components/tables/columns'
import { DataTable } from '@/components/tables/DataTable'
import type { ListParams } from '@/hooks/useListParams'
import { labelOf } from '@/types/labels'
import { downloadCsv } from '@/utils/csv'
import { formatDateTime, maskMobile } from '@/utils/format'
import { filterGatePasses, filterKidPasses, GATE_PASS_CSV, hasPassFilters, KID_PASS_CSV, passExportFilename } from '../filters'
import { useGatePassLog, useKidPassLog, type PassLog } from '../hooks'
import { GATE_PASS_PURPOSE_LABELS, GATE_PASS_STATUS_LABELS, KID_PASS_STATUS_LABELS, KID_PASS_TYPE_LABELS } from '../labels'
import type { GatePass, KidExitPass, PassFilters } from '../types'
import { PassFilterBar } from './PassFilterBar'

/** The browser-side filters from the URL, as one object that only changes when a filter does. */
function usePassFilters(list: ListParams): PassFilters {
  const { from, to, flatId, status, type } = list.filters
  const q = list.q || undefined
  return useMemo(() => ({ from, to, flatId, status, type, q }), [from, to, flatId, status, type, q])
}

const windowText = (from: string, until: string) => `${formatDateTime(from)} – ${formatDateTime(until)}`

function BrowserFilterNote({ log, shown }: { log: PassLog<unknown> | undefined; shown: number }) {
  if (!log) return null
  return (
    <InlineAlert tone={log.complete ? 'info' : 'warning'} className="mb-4">
      {log.complete
        ? `Filters run in your browser over all ${log.items.length} passes (the server can only split current and past passes). The export contains every filtered pass (${shown}), not just this page.`
        : `Only ${log.items.length} of ${log.total} passes could be loaded, so filters and the export may miss older passes.`}
    </InlineAlert>
  )
}

function pageOf<T>(rows: T[], list: ListParams) {
  return {
    rows: rows.slice(list.page * list.size, (list.page + 1) * list.size),
    pagination: { page: list.page, size: list.size, totalElements: rows.length, totalPages: Math.max(1, Math.ceil(rows.length / list.size)), onPageChange: list.setPage, onSizeChange: list.setSize },
  }
}

const gcol = columnHelper<GatePass>()

export function GatePassTable({ list }: { list: ListParams }) {
  const log = useGatePassLog()
  const filters = usePassFilters(list)
  const filtered = useMemo(() => filterGatePasses(log.data?.items ?? [], filters), [log.data, filters])
  const { rows, pagination } = pageOf(filtered, list)
  const columns = useMemo<Columns<GatePass>>(
    () => [
      gcol.accessor('code', { header: 'Code', cell: ({ getValue }) => <span className="font-mono font-medium text-heading">{getValue()}</span> }),
      gcol.accessor((p) => p.flat.label, { id: 'flat', header: 'Flat' }),
      gcol.accessor('purpose', { header: 'Purpose', cell: ({ getValue }) => labelOf(GATE_PASS_PURPOSE_LABELS, getValue()) }),
      gcol.display({
        id: 'items',
        header: 'Items',
        cell: ({ row }) => <span className="line-clamp-2 max-w-xs text-xs">{row.original.items.map((i) => `${i.name} ×${i.quantity}`).join(', ')}</span>,
      }),
      gcol.display({
        id: 'carrier',
        header: 'Carrier',
        cell: ({ row }) => (
          <span className="text-xs">
            {row.original.carrier.name}
            <span className="block text-muted-foreground">{[maskMobile(row.original.carrier.mobile), row.original.vehicleNumber].filter((v) => v && v !== '—').join(' · ')}</span>
          </span>
        ),
      }),
      gcol.display({ id: 'window', header: 'Valid', cell: ({ row }) => <span className="text-xs">{windowText(row.original.validFrom, row.original.validUntil)}</span> }),
      gcol.accessor('status', { header: 'Status', cell: ({ getValue }) => <StatusBadge status={getValue()} labels={GATE_PASS_STATUS_LABELS} /> }),
      gcol.display({
        id: 'checked',
        header: 'Checked at gate',
        cell: ({ row }) => {
          const p = row.original
          if (!p.checkedAt) return <span className="text-muted-foreground">—</span>
          return (
            <span className="text-xs">
              {formatDateTime(p.checkedAt)}
              <span className="block text-muted-foreground">{[p.checkedBy, p.gate?.name].filter(Boolean).join(' · ')}</span>
              {p.rejectionReason && <span className="block text-danger">{p.rejectionReason}</span>}
            </span>
          )
        },
      }),
    ],
    [],
  )
  return (
    <>
      <PassFilterBar
        list={list}
        statusLabels={GATE_PASS_STATUS_LABELS}
        typeLabel="Purpose"
        typeLabels={GATE_PASS_PURPOSE_LABELS}
        searchPlaceholder="Search code, carrier, vehicle, item or flat…"
        exportCount={filtered.length}
        onExport={() => downloadCsv(passExportFilename('gate-passes', filters), filtered, GATE_PASS_CSV)}
      />
      <BrowserFilterNote log={log.data} shown={filtered.length} />
      <DataTable
        caption="Gate passes"
        columns={columns}
        data={log.data ? rows : undefined}
        getRowId={(p) => p.id}
        isLoading={log.isLoading}
        isFetching={log.isFetching}
        error={log.error}
        onRetry={() => log.refetch()}
        filtered={hasPassFilters(filters)}
        emptyTitle="No gate passes yet"
        emptyDescription="Residents create gate passes in the app when items leave their flat."
        pagination={log.data && pagination}
        renderCard={(p) => (
          <div>
            <div className="flex items-start justify-between gap-2">
              <p className="font-medium text-heading"><span className="font-mono">{p.code}</span> · {p.flat.label}</p>
              <StatusBadge status={p.status} labels={GATE_PASS_STATUS_LABELS} />
            </div>
            <p className="text-xs text-muted-foreground">{labelOf(GATE_PASS_PURPOSE_LABELS, p.purpose)} · {p.carrier.name} · {formatDateTime(p.validFrom)}</p>
          </div>
        )}
      />
    </>
  )
}

const kcol = columnHelper<KidExitPass>()

export function KidPassTable({ list }: { list: ListParams }) {
  const log = useKidPassLog()
  const filters = usePassFilters(list)
  const filtered = useMemo(() => filterKidPasses(log.data?.items ?? [], filters), [log.data, filters])
  const { rows, pagination } = pageOf(filtered, list)
  const columns = useMemo<Columns<KidExitPass>>(
    () => [
      kcol.accessor((p) => p.flat.label, { id: 'flat', header: 'Flat' }),
      kcol.accessor((p) => p.child.name, { id: 'child', header: 'Child', cell: ({ getValue }) => <span className="font-medium text-heading">{getValue()}</span> }),
      kcol.accessor('companion', { header: 'Companion', cell: ({ getValue }) => getValue() ?? <span className="text-muted-foreground">Alone</span> }),
      kcol.display({ id: 'window', header: 'Allowed out', cell: ({ row }) => <span className="text-xs">{windowText(row.original.validFrom, row.original.validUntil)}</span> }),
      kcol.accessor('status', { header: 'Status', cell: ({ getValue }) => <StatusBadge status={getValue()} labels={KID_PASS_STATUS_LABELS} /> }),
      kcol.display({
        id: 'exit',
        header: 'Left',
        cell: ({ row }) =>
          row.original.exitAt ? (
            <span className="text-xs">
              {formatDateTime(row.original.exitAt)}
              <span className="block text-muted-foreground">{[row.original.exitGate?.name, row.original.exitRecordedBy].filter(Boolean).join(' · ')}</span>
            </span>
          ) : (
            <span className="text-muted-foreground">—</span>
          ),
      }),
      kcol.display({
        id: 'return',
        header: 'Returned',
        cell: ({ row }) =>
          row.original.returnAt ? (
            <span className="text-xs">
              {formatDateTime(row.original.returnAt)}
              <span className="block text-muted-foreground">{row.original.returnRecordedBy}</span>
            </span>
          ) : (
            <span className="text-muted-foreground">—</span>
          ),
      }),
      kcol.accessor((p) => p.createdBy.name, { id: 'createdBy', header: 'Created by', meta: { hideOnTablet: true } }),
    ],
    [],
  )
  return (
    <>
      <PassFilterBar
        list={list}
        statusLabels={KID_PASS_STATUS_LABELS}
        typeLabel="Goes"
        typeLabels={KID_PASS_TYPE_LABELS}
        searchPlaceholder="Search child, companion, parent or flat…"
        exportCount={filtered.length}
        onExport={() => downloadCsv(passExportFilename('kid-exit-passes', filters), filtered, KID_PASS_CSV)}
      />
      <BrowserFilterNote log={log.data} shown={filtered.length} />
      <DataTable
        caption="Kid exit passes"
        columns={columns}
        data={log.data ? rows : undefined}
        getRowId={(p) => p.id}
        isLoading={log.isLoading}
        isFetching={log.isFetching}
        error={log.error}
        onRetry={() => log.refetch()}
        filtered={hasPassFilters(filters)}
        emptyTitle="No kid exit passes yet"
        emptyDescription="Parents create kid exit passes in the app; guards record the exit and the return."
        pagination={log.data && pagination}
        renderCard={(p) => (
          <div>
            <div className="flex items-start justify-between gap-2">
              <p className="font-medium text-heading">{p.child.name} · {p.flat.label}</p>
              <StatusBadge status={p.status} labels={KID_PASS_STATUS_LABELS} />
            </div>
            <p className="text-xs text-muted-foreground">{p.companion ?? 'Alone'} · {windowText(p.validFrom, p.validUntil)}</p>
          </div>
        )}
      />
    </>
  )
}
