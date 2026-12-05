import { Download, MoreHorizontal, Pencil, Plus, Power } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/feedback/ConfirmDialog'
import { StatusBadge } from '@/components/feedback/StatusBadge'
import { PageHeader } from '@/components/layout/PageHeader'
import { columnHelper, type Columns } from '@/components/tables/columns'
import { DataTable } from '@/components/tables/DataTable'
import { FilterSelect, SearchInput, TableToolbar } from '@/components/tables/TableToolbar'
import { ExportButton } from '@/components/tables/ExportButton'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { useTowers } from '@/features/towers/hooks'
import { useListParams } from '@/hooks/useListParams'
import { errorMessage } from '@/services/apiError'
import type { ActiveStatus } from '@/types/api'
import { downloadCsv } from '@/utils/csv'
import { useOccupancyIndex } from '@/features/residents/hooks'
import { FlatFormDialog } from '../components/FlatFormDialog'
import { FlatOccupancy } from '../components/FlatOccupancy'
import { useFlats, useUpdateFlatStatus } from '../hooks'
import type { Flat } from '../types'

const col = columnHelper<Flat>()

export function FlatsPage() {
  const list = useListParams({ size: 20 })
  const navigate = useNavigate()
  const towers = useTowers()
  const towerId = list.filters.towerId
  const tower = towers.data?.find((t) => t.id === towerId)
  const flats = useFlats({
    q: list.q || undefined,
    towerId,
    wingId: list.filters.wingId,
    status: list.filters.status as ActiveStatus | undefined,
    page: list.page,
    size: list.size,
    sort: list.sort,
  })
  const occupancy = useOccupancyIndex()
  const statusMutation = useUpdateFlatStatus()
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Flat | null>(null)
  const [toggling, setToggling] = useState<Flat | null>(null)

  const columns = useMemo<Columns<Flat>>(
    () => [
      col.accessor('label', {
        header: 'Flat',
        meta: { sortField: 'flatNumber' },
        cell: ({ row }) => (
          <Link to={`/society/flats/${row.original.id}`} className="font-semibold text-heading hover:underline">
            {row.original.label}
          </Link>
        ),
      }),
      col.accessor('towerName', { header: 'Tower', cell: ({ row }) => `${row.original.towerName}${row.original.wingName ? ` · ${row.original.wingName}` : ''}` }),
      col.accessor('floorNumber', { header: 'Floor', meta: { sortField: 'floorNumber' }, cell: ({ getValue }) => (getValue() === 0 ? 'Ground' : getValue()) }),
      col.accessor('flatType', { header: 'Type', meta: { hideOnTablet: true }, cell: ({ row }) => [row.original.flatType, row.original.areaSqft ? `${row.original.areaSqft} sq ft` : null].filter(Boolean).join(' · ') || '—' }),
      col.display({ id: 'occupancy', header: 'Occupancy', cell: ({ row }) => <FlatOccupancy flatId={row.original.id} /> }),
      col.accessor('status', { header: 'Status', cell: ({ getValue }) => <StatusBadge status={getValue()} /> }),
      col.display({
        id: 'actions',
        header: () => <span className="sr-only">Actions</span>,
        meta: { className: 'text-right' },
        cell: ({ row }) => (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${row.original.label}`}>
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuItem onSelect={() => { setEditing(row.original); setFormOpen(true) }}><Pencil /> Edit</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setToggling(row.original)} destructive={row.original.status === 'ACTIVE'}>
                <Power /> {row.original.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ),
      }),
    ],
    [setEditing, setFormOpen, setToggling],
  )

  return (
    <>
      <PageHeader
        title="Flats"
        description="Search flats, check occupancy and keep the structure up to date."
        backTo="/society/towers"
        backLabel="Towers"
        actions={
          <Button onClick={() => { setEditing(null); setFormOpen(true) }} disabled={!towers.data?.length}>
            <Plus /> Add flat
          </Button>
        }
      />
      <TableToolbar
        showReset={list.hasActiveFilters}
        onReset={list.resetFilters}
        actions={
          <ExportButton variant="outline" size="sm" disabled={!flats.data?.content.length} onClick={() =>
            downloadCsv('flats', flats.data?.content ?? [], [
              { header: 'Flat', value: (f) => f.label },
              { header: 'Tower', value: (f) => f.towerName },
              { header: 'Wing', value: (f) => f.wingName },
              { header: 'Floor', value: (f) => f.floorNumber },
              { header: 'Type', value: (f) => f.flatType },
              { header: 'Area (sq ft)', value: (f) => f.areaSqft },
              { header: 'Occupied', value: (f) => (occupancy.data ? (occupancy.data.byFlat.has(f.id) ? 'Yes' : 'No') : '') },
              { header: 'Status', value: (f) => f.status },
            ])
          }>
            <Download /> Export page
          </ExportButton>
        }
      >
        <SearchInput value={list.q} onChange={list.setQ} placeholder="Search flat number or label…" />
        <FilterSelect label="Tower" value={towerId} onChange={(v) => list.setFilters({ towerId: v, wingId: undefined })} options={(towers.data ?? []).map((t) => ({ value: t.id, label: t.name }))} />
        {!!tower?.wings.length && (
          <FilterSelect label="Wing" value={list.filters.wingId} onChange={(v) => list.setFilter('wingId', v)} options={tower.wings.map((w) => ({ value: w.id, label: w.name }))} />
        )}
        <FilterSelect label="Status" value={list.filters.status} onChange={(v) => list.setFilter('status', v)} options={[{ value: 'ACTIVE', label: 'Active' }, { value: 'INACTIVE', label: 'Inactive' }]} />
      </TableToolbar>
      <DataTable
        caption="Flats"
        columns={columns}
        data={flats.data?.content}
        getRowId={(f) => f.id}
        isLoading={flats.isLoading}
        isFetching={flats.isFetching}
        error={flats.error}
        onRetry={() => flats.refetch()}
        sort={list.sort}
        onSortChange={list.setSort}
        filtered={list.hasActiveFilters}
        emptyTitle="No flats yet"
        emptyDescription="Use bulk create on the Towers page to add a whole tower at once."
        onRowClick={(f) => navigate(`/society/flats/${f.id}`)}
        renderCard={(f) => (
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="font-semibold text-heading">{f.label}</p>
              <div className="text-sm"><FlatOccupancy flatId={f.id} /></div>
            </div>
            <StatusBadge status={f.status} />
          </div>
        )}
        pagination={flats.data && { page: flats.data.number, size: flats.data.size, totalElements: flats.data.totalElements, totalPages: flats.data.totalPages, onPageChange: list.setPage, onSizeChange: list.setSize }}
      />
      <p className="mt-3 text-xs text-muted-foreground">
        Occupancy comes from the active-resident list (GET /flats does not return occupants). Filtering by occupied / vacant needs a backend filter that does not exist yet.
      </p>

      <FlatFormDialog flat={editing} towers={towers.data ?? []} defaultTowerId={towerId} open={formOpen} onOpenChange={setFormOpen} />
      <ConfirmDialog
        open={!!toggling}
        onOpenChange={(o) => !o && setToggling(null)}
        title={toggling?.status === 'ACTIVE' ? `Deactivate flat ${toggling?.label}?` : `Activate flat ${toggling?.label}?`}
        description={toggling?.status === 'ACTIVE' ? 'Guards can no longer select this flat for visitors and deliveries.' : 'The flat becomes available again.'}
        confirmLabel={toggling?.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}
        destructive={toggling?.status === 'ACTIVE'}
        reasonLabel="Reason"
        loading={statusMutation.isPending}
        onConfirm={(reason) =>
          toggling &&
          statusMutation.mutate(
            { id: toggling.id, body: { status: toggling.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE', reason: reason || null } },
            { onSuccess: () => { toast.success('Flat updated'); setToggling(null) }, onError: (e) => toast.error(errorMessage(e)) },
          )
        }
      />
    </>
  )
}
