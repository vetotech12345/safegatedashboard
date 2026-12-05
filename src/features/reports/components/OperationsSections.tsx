import { useQueries } from '@tanstack/react-query'
import { Download } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { Meter } from '@/components/charts/BarList'
import { ChartCard } from '@/components/charts/ChartCard'
import { EmptyState, ErrorState, ListSkeleton } from '@/components/feedback/States'
import { Pagination } from '@/components/tables/Pagination'
import { Badge } from '@/components/ui/badge'
import { ExportButton } from '@/components/tables/ExportButton'
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Select } from '@/components/ui/input'
import { flatsApi } from '@/features/flats/api'
import { useGuardActivity, useGuards } from '@/features/guards/hooks'
import { useOccupancyIndex } from '@/features/residents/hooks'
import { useTowers } from '@/features/towers/hooks'
import { useSocietyStore } from '@/store/societyStore'
import { downloadCsv } from '@/utils/csv'
import { formatDateTime, formatNumber, formatPercent } from '@/utils/format'
import { useAdminDashboard } from '../hooks'

export function GuardActivitySection() {
  const guards = useGuards({ size: 100, sort: 'createdAt,asc' })
  const [guardId, setGuardId] = useState<string>('')
  const [page, setPage] = useState(0)
  const selected = guardId || guards.data?.content[0]?.id
  const activity = useGuardActivity(selected, page, 20)
  const items = activity.data?.content ?? []
  const counts = items.reduce<Record<string, number>>((acc, i) => ({ ...acc, [i.kind]: (acc[i.kind] ?? 0) + 1 }), {})

  if (guards.error) return <Card><ErrorState error={guards.error} onRetry={() => guards.refetch()} /></Card>
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Guards</CardTitle>
            <CardDescription>Current gate, shift and duty status.</CardDescription>
          </div>
        </CardHeader>
        <div className="scrollbar-thin overflow-x-auto pb-2 pt-3">
          {guards.isLoading ? <ListSkeleton rows={3} /> : (
            <table className="w-full min-w-[560px] text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <th className="px-5 py-2 font-semibold">Guard</th>
                  <th className="px-3 py-2 font-semibold">Gate</th>
                  <th className="px-3 py-2 font-semibold">Shift</th>
                  <th className="px-5 py-2 font-semibold">Duty</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {guards.data?.content.map((g) => (
                  <tr key={g.id}>
                    <td className="px-5 py-2.5"><Link to={`/society/guards/${g.id}`} className="font-medium text-heading hover:underline">{g.name}</Link></td>
                    <td className="px-3 py-2.5">{g.assignment?.gate.name ?? <Badge tone="warning">No gate</Badge>}</td>
                    <td className="px-3 py-2.5">{g.assignment?.shiftLabel ?? '—'}</td>
                    <td className="px-5 py-2.5">{g.status !== 'ACTIVE' ? <Badge>Inactive</Badge> : g.onDuty ? <Badge tone="success" dot>On duty</Badge> : <Badge dot>Off duty</Badge>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </Card>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Activity log</CardTitle>
            <CardDescription>Everything one guard recorded, newest first. The backend has no date filter for this log.</CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Select
              aria-label="Guard"
              className="w-56"
              value={selected ?? ''}
              onChange={(e) => { setGuardId(e.target.value); setPage(0) }}
              options={(guards.data?.content ?? []).map((g) => ({ value: g.id, label: g.name }))}
            />
            <ExportButton variant="outline" size="sm" disabled={!items.length} onClick={() =>
              downloadCsv('guard-activity', items, [
                { header: 'Time', value: (i) => i.at },
                { header: 'Kind', value: (i) => i.kind },
                { header: 'Activity', value: (i) => i.title },
                { header: 'Status', value: (i) => i.status },
              ])
            }>
              <Download /> Export page
            </ExportButton>
          </div>
        </CardHeader>
        <div className="pt-3">
          {Object.keys(counts).length > 0 && (
            <div className="flex flex-wrap gap-2 px-5 pb-3">
              {Object.entries(counts).map(([k, v]) => <Badge key={k}>{k.toLowerCase()}: {v}</Badge>)}
              <span className="text-xs text-muted-foreground">on this page</span>
            </div>
          )}
          {activity.isLoading ? <ListSkeleton rows={5} /> : activity.error ? <ErrorState error={activity.error} compact /> : !items.length ? (
            <EmptyState title="No activity recorded for this guard." className="py-8" />
          ) : (
            <>
              <ul className="divide-y divide-border">
                {items.map((i, idx) => (
                  <li key={`${i.at}-${idx}`} className="flex items-center gap-3 px-5 py-2.5 text-sm">
                    <Badge className="w-20 justify-center">{i.kind.toLowerCase()}</Badge>
                    <span className="min-w-0 flex-1 truncate text-heading">{i.title}</span>
                    <span className="tabular shrink-0 text-xs text-muted-foreground">{formatDateTime(i.at)}</span>
                  </li>
                ))}
              </ul>
              {activity.data && <Pagination page={activity.data.number} size={activity.data.size} totalElements={activity.data.totalElements} totalPages={activity.data.totalPages} onPageChange={setPage} />}
            </>
          )}
        </div>
      </Card>
    </div>
  )
}

export function OccupancySection() {
  const societyId = useSocietyStore((s) => s.societyId)
  const dashboard = useAdminDashboard()
  const towers = useTowers()
  const index = useOccupancyIndex()
  // Flat count per tower (one tiny request each); occupancy comes from the active-resident index
  // because GET /flats does not return occupants.
  const totals = useQueries({
    queries: (towers.data ?? []).map((t) => ({
      queryKey: ['flats', societyId, 'tower-total', t.id],
      queryFn: ({ signal }: { signal: AbortSignal }) => flatsApi.list({ towerId: t.id, size: 1 }, signal),
    })),
  })
  const occupiedByTower = new Map<string, Set<string>>()
  for (const [flatId, residents] of index.data?.byFlat ?? []) {
    const code = residents[0]?.flat.tower
    if (!code) continue
    occupiedByTower.set(code, (occupiedByTower.get(code) ?? new Set()).add(flatId))
  }
  const rows = (towers.data ?? []).map((t, i) => ({
    tower: t,
    total: totals[i]?.data?.totalElements ?? 0,
    occupied: occupiedByTower.get(t.code)?.size ?? 0,
  }))
  const d = dashboard.data

  return (
    <div className="space-y-4">
      <ChartCard
        title="Society occupancy"
        description={d ? `${formatNumber(d.occupiedFlats)} of ${formatNumber(d.totalFlats)} active flats occupied (${formatPercent(d.occupiedFlats, d.totalFlats)})` : undefined}
        isLoading={dashboard.isLoading || towers.isLoading || index.isLoading}
        error={dashboard.error ?? towers.error ?? index.error}
        height={120}
        actions={
          <ExportButton variant="outline" size="sm" disabled={!rows.length} onClick={() =>
            downloadCsv('occupancy', rows, [
              { header: 'Tower', value: (r) => r.tower.name },
              { header: 'Flats', value: (r) => r.total },
              { header: 'Occupied', value: (r) => r.occupied },
              { header: 'Vacant', value: (r) => Math.max(0, r.total - r.occupied) },
            ])
          }>
            <Download /> Export CSV
          </ExportButton>
        }
        table={{ columns: ['Tower', 'Flats', 'Occupied'], rows: rows.map((r) => [r.tower.name, r.total, r.occupied]) }}
      >
        <div className="space-y-5">
          {d && <Meter label="Whole society" value={d.occupiedFlats} total={d.totalFlats} hint={`${formatNumber(d.activeResidents)} active residents · ${formatNumber(d.pendingResidentRequests)} pending requests`} />}
          {rows.map((r) => (
            <Meter key={r.tower.id} label={`${r.tower.name}${r.tower.status === 'INACTIVE' ? ' (inactive)' : ''}`} value={r.occupied} total={r.total} />
          ))}
        </div>
      </ChartCard>
      {index.data && !index.data.complete && <p className="text-xs text-muted-foreground">Per-tower counts use the first 2,000 active residents.</p>}
    </div>
  )
}
