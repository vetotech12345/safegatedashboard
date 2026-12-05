import { Download, X } from 'lucide-react'
import { useMemo } from 'react'
import { columnHelper, type Columns } from '@/components/tables/columns'
import { DataTable } from '@/components/tables/DataTable'
import { FilterSelect, TableToolbar } from '@/components/tables/TableToolbar'
import { Badge } from '@/components/ui/badge'
import { ExportButton } from '@/components/tables/ExportButton'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useListParams } from '@/hooks/useListParams'
import { downloadCsv } from '@/utils/csv'
import { formatDateTime, humanize } from '@/utils/format'
import { useAuditLogs } from '../hooks'
import type { AuditLog } from '../types'

/** Action and entity codes recorded by the backend (AuditService.record calls). */
const ACTIONS = [
  'SOCIETY_CREATED', 'SOCIETY_UPDATED', 'SOCIETY_STATUS_CHANGED', 'SOCIETY_SETTINGS_UPDATED', 'SOCIETY_ADMIN_ADDED', 'SOCIETY_ADMIN_REMOVED',
  'TOWER_CREATED', 'TOWER_UPDATED', 'WING_CREATED', 'FLAT_CREATED', 'FLAT_UPDATED', 'FLAT_STATUS_CHANGED', 'FLATS_BULK_CREATED',
  'RESIDENT_CREATED', 'RESIDENT_REQUESTED', 'RESIDENT_APPROVED', 'RESIDENT_REJECTED', 'RESIDENT_UPDATED', 'RESIDENT_ENDED', 'RESIDENT_TRANSFERRED',
  'GUARD_CREATED', 'GUARD_UPDATED', 'GUARD_STATUS_CHANGED', 'GUARD_ASSIGNED', 'GATE_CREATED', 'GATE_UPDATED', 'GATE_STATUS_CHANGED',
  'STAFF_CREATED', 'STAFF_UPDATED', 'STAFF_STATUS_CHANGED', 'NOTICE_CREATED', 'NOTICE_UPDATED', 'NOTICE_PUBLISHED', 'NOTICE_DELETED',
  'USER_STATUS_CHANGED', 'PLATFORM_SETTINGS_UPDATED',
  'ROLE_CREATED', 'ROLE_DUPLICATED', 'ROLE_UPDATED', 'ROLE_STATUS_CHANGED', 'ROLE_DELETED', 'ROLE_ASSIGNED', 'ROLE_REMOVED',
]
const ENTITIES = ['SOCIETY', 'TOWER', 'WING', 'FLAT', 'RESIDENT', 'GUARD', 'GATE', 'DOMESTIC_STAFF', 'NOTICE', 'ROLE', 'USER', 'PLATFORM']

const col = columnHelper<AuditLog>()

function actionTone(action: string) {
  if (/DELETED|REMOVED|REJECTED|ENDED/.test(action)) return 'danger' as const
  if (/STATUS|ASSIGNED|TRANSFERRED/.test(action)) return 'warning' as const
  if (/CREATED|ADDED|APPROVED|PUBLISHED/.test(action)) return 'success' as const
  return 'neutral' as const
}

export function AuditLogTable({ platformWide = false }: { platformWide?: boolean }) {
  const list = useListParams({ size: 20 })
  // Own URL keys (since/until) so they never mix with a host page's tab or report range.
  const f = list.filters
  const hasFilters = !!(f.action || f.entityType || f.entityId || f.since || f.until)
  const reset = () => list.setFilters({ action: undefined, entityType: undefined, entityId: undefined, since: undefined, until: undefined })
  const logs = useAuditLogs(
    { action: f.action, entityType: f.entityType, entityId: f.entityId, from: f.since, to: f.until, page: list.page, size: list.size },
    { platformWide },
  )
  const columns = useMemo<Columns<AuditLog>>(
    () => [
      col.accessor('occurredAt', { header: 'Time', cell: ({ getValue }) => <span className="tabular whitespace-nowrap text-xs">{formatDateTime(getValue())}</span> }),
      col.accessor('actorName', { header: 'Who', cell: ({ getValue }) => getValue() ?? 'System' }),
      col.accessor('action', { header: 'Action', cell: ({ getValue }) => <Badge tone={actionTone(getValue())}>{humanize(getValue())}</Badge> }),
      col.accessor('summary', { header: 'Summary', meta: { className: 'max-w-md' }, cell: ({ getValue }) => <span className="line-clamp-2 text-heading">{getValue()}</span> }),
      col.accessor('entityType', { header: 'Record', meta: { hideOnTablet: true }, cell: ({ getValue }) => humanize(getValue()) }),
    ],
    [],
  )
  return (
    <>
      <TableToolbar
        showReset={hasFilters}
        onReset={reset}
        actions={
          <ExportButton variant="outline" size="sm" disabled={!logs.data?.content.length} onClick={() =>
            downloadCsv('audit-log', logs.data?.content ?? [], [
              { header: 'Time', value: (l) => l.occurredAt },
              { header: 'Actor', value: (l) => l.actorName },
              { header: 'Action', value: (l) => l.action },
              { header: 'Record type', value: (l) => l.entityType },
              { header: 'Summary', value: (l) => l.summary },
            ])
          }>
            <Download /> Export page
          </ExportButton>
        }
      >
        <FilterSelect label="Action" value={f.action} onChange={(v) => list.setFilter('action', v)} options={ACTIONS.map((a) => ({ value: a, label: humanize(a) }))} className="sm:w-56" />
        <FilterSelect label="Record" value={f.entityType} onChange={(v) => list.setFilter('entityType', v)} options={ENTITIES.map((e) => ({ value: e, label: humanize(e) }))} />
        <Input type="date" aria-label="From date" title="From" className="w-full sm:w-40" value={f.since ?? ''} max={f.until} onChange={(e) => list.setFilter('since', e.target.value || undefined)} />
        <Input type="date" aria-label="To date" title="To" className="w-full sm:w-40" value={f.until ?? ''} min={f.since} onChange={(e) => list.setFilter('until', e.target.value || undefined)} />
        {f.entityId && (
          <Button variant="outline" size="sm" onClick={() => list.setFilter('entityId', undefined)} aria-label="Show all records again">
            One record only <X />
          </Button>
        )}
      </TableToolbar>
      <DataTable
        caption="Audit log"
        columns={columns}
        data={logs.data?.content}
        getRowId={(l) => l.id}
        isLoading={logs.isLoading}
        isFetching={logs.isFetching}
        error={logs.error}
        onRetry={() => logs.refetch()}
        filtered={hasFilters}
        emptyTitle="No audit entries"
        renderCard={(l) => (
          <div>
            <p className="text-sm text-heading">{l.summary}</p>
            <p className="text-xs text-muted-foreground">{l.actorName ?? 'System'} · {formatDateTime(l.occurredAt)}</p>
          </div>
        )}
        pagination={logs.data && { page: logs.data.number, size: logs.data.size, totalElements: logs.data.totalElements, totalPages: logs.data.totalPages, onPageChange: list.setPage, onSizeChange: list.setSize }}
      />
    </>
  )
}
