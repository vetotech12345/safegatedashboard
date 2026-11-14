import { Building2, Download, Plus } from 'lucide-react'
import { useMemo } from 'react'
import { Link, useNavigate } from 'react-router'
import { StatusBadge } from '@/components/feedback/StatusBadge'
import { PageHeader } from '@/components/layout/PageHeader'
import { columnHelper, type Columns } from '@/components/tables/columns'
import { DataTable } from '@/components/tables/DataTable'
import { FilterSelect, SearchInput, TableToolbar } from '@/components/tables/TableToolbar'
import { Button } from '@/components/ui/button'
import { useListParams } from '@/hooks/useListParams'
import { SUBSCRIPTION_PLAN_LABELS } from '@/types/labels'
import { downloadCsv } from '@/utils/csv'
import { formatDate } from '@/utils/format'
import { useSocieties } from '../hooks'
import type { Society, SocietyStatus } from '../types'

const col = columnHelper<Society>()

export function SocietiesPage() {
  const list = useListParams({ sort: 'name,asc' })
  const navigate = useNavigate()
  const query = {
    q: list.q || undefined,
    status: list.filters.status as SocietyStatus | undefined,
    page: list.page,
    size: list.size,
    sort: list.sort,
  }
  const societies = useSocieties(query)

  const columns = useMemo<Columns<Society>>(
    () => [
      col.accessor('name', {
        header: 'Society',
        meta: { sortField: 'name' },
        cell: ({ row }) => (
          <div className="flex items-center gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary">
              <Building2 className="size-4" />
            </span>
            <div className="min-w-0">
              <Link to={`/admin/societies/${row.original.id}`} className="block truncate font-medium text-heading hover:underline">
                {row.original.name}
              </Link>
              <span className="text-xs text-muted-foreground">{row.original.code}</span>
            </div>
          </div>
        ),
      }),
      col.accessor('city', {
        header: 'Location',
        meta: { sortField: 'city' },
        cell: ({ row }) => (
          <span>
            {row.original.city}
            <span className="block text-xs text-muted-foreground">{row.original.state}</span>
          </span>
        ),
      }),
      col.accessor('subscriptionPlan', {
        header: 'Plan',
        cell: ({ row }) => (
          <span>
            <StatusBadge status={row.original.subscriptionPlan} labels={SUBSCRIPTION_PLAN_LABELS} />
            {row.original.subscriptionValidUntil && (
              <span className="mt-1 block text-xs text-muted-foreground">until {formatDate(row.original.subscriptionValidUntil)}</span>
            )}
          </span>
        ),
      }),
      col.accessor('status', { header: 'Status', meta: { sortField: 'status' }, cell: ({ getValue }) => <StatusBadge status={getValue()} /> }),
      col.accessor('createdAt', { header: 'Created', meta: { sortField: 'createdAt', hideOnTablet: true }, cell: ({ getValue }) => formatDate(getValue()) }),
      col.display({
        id: 'actions',
        header: () => <span className="sr-only">Actions</span>,
        meta: { className: 'text-right' },
        cell: ({ row }) => (
          <div className="flex justify-end gap-1">
            <Button variant="ghost" size="sm" asChild>
              <Link to={`/admin/societies/${row.original.id}`}>View</Link>
            </Button>
            <Button variant="ghost" size="sm" asChild>
              <Link to={`/admin/societies/${row.original.id}/edit`}>Edit</Link>
            </Button>
          </div>
        ),
      }),
    ],
    [],
  )

  const exportCsv = () =>
    downloadCsv('societies', societies.data?.content ?? [], [
      { header: 'Code', value: (s) => s.code },
      { header: 'Name', value: (s) => s.name },
      { header: 'City', value: (s) => s.city },
      { header: 'State', value: (s) => s.state },
      { header: 'Status', value: (s) => s.status },
      { header: 'Plan', value: (s) => s.subscriptionPlan },
      { header: 'Valid until', value: (s) => s.subscriptionValidUntil },
      { header: 'Created', value: (s) => s.createdAt },
    ])

  return (
    <>
      <PageHeader
        title="Societies"
        description="Create societies, manage their status and assign administrators."
        actions={
          <Button asChild>
            <Link to="/admin/societies/new">
              <Plus /> New society
            </Link>
          </Button>
        }
      />
      <TableToolbar
        showReset={list.hasActiveFilters}
        onReset={list.resetFilters}
        actions={
          <Button variant="outline" size="sm" onClick={exportCsv} disabled={!societies.data?.content.length}>
            <Download /> Export page
          </Button>
        }
      >
        <SearchInput value={list.q} onChange={list.setQ} placeholder="Search name, code or city…" />
        <FilterSelect
          label="Status"
          value={list.filters.status}
          onChange={(v) => list.setFilter('status', v)}
          options={[
            { value: 'ACTIVE', label: 'Active' },
            { value: 'INACTIVE', label: 'Inactive' },
          ]}
        />
      </TableToolbar>
      <DataTable
        caption="Societies"
        columns={columns}
        data={societies.data?.content}
        getRowId={(s) => s.id}
        isLoading={societies.isLoading}
        isFetching={societies.isFetching}
        error={societies.error}
        onRetry={() => societies.refetch()}
        sort={list.sort}
        onSortChange={list.setSort}
        filtered={list.hasActiveFilters}
        emptyTitle="No societies yet"
        emptyDescription="Create the first society to start onboarding residents and guards."
        onRowClick={(s) => navigate(`/admin/societies/${s.id}`)}
        renderCard={(s) => (
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate font-medium text-heading">{s.name}</p>
              <p className="text-xs text-muted-foreground">
                {s.code} · {s.city}, {s.state}
              </p>
            </div>
            <StatusBadge status={s.status} />
          </div>
        )}
        pagination={
          societies.data && {
            page: societies.data.number,
            size: societies.data.size,
            totalElements: societies.data.totalElements,
            totalPages: societies.data.totalPages,
            onPageChange: list.setPage,
            onSizeChange: list.setSize,
          }
        }
      />
    </>
  )
}
