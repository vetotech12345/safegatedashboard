import { Plus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { StatusBadge } from '@/components/feedback/StatusBadge'
import { PageHeader } from '@/components/layout/PageHeader'
import { columnHelper, type Columns } from '@/components/tables/columns'
import { DataTable } from '@/components/tables/DataTable'
import { FilterSelect, SearchInput, TableToolbar } from '@/components/tables/TableToolbar'
import { Avatar } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useAccess } from '@/hooks/useAccess'
import { useListParams } from '@/hooks/useListParams'
import { STAFF_CATEGORY_LABELS, labelOf, optionsFrom } from '@/types/labels'
import { formatRelative, formatTime, maskMobile } from '@/utils/format'
import { StaffFormDialog } from '../components/StaffFormDialog'
import { useStaffList } from '../hooks'
import type { Staff, StaffCategory, StaffPresence } from '../types'

const col = columnHelper<Staff>()

export function PresenceBadge({ staff }: { staff: Staff }) {
  if (staff.status !== 'ACTIVE') return <Badge tone="neutral">Inactive</Badge>
  return staff.inside ? <Badge tone="primary" dot>Inside since {formatTime(staff.lastCheckInAt)}</Badge> : <Badge tone="neutral" dot>Outside</Badge>
}

export function StaffPage() {
  const list = useListParams()
  const canCreate = useAccess().can('STAFF_CREATE')
  const navigate = useNavigate()
  const staff = useStaffList({
    q: list.q || undefined,
    presence: list.filters.presence as StaffPresence | undefined,
    category: list.filters.category as StaffCategory | undefined,
    page: list.page,
    size: list.size,
  })
  const [creating, setCreating] = useState(false)

  const columns = useMemo<Columns<Staff>>(
    () => [
      col.accessor('name', {
        header: 'Staff member',
        cell: ({ row }) => (
          <div className="flex items-center gap-3">
            <Avatar name={row.original.name} src={row.original.photoUrl} size="sm" />
            <div className="min-w-0">
              <Link to={`/society/domestic-help/${row.original.id}`} className="block truncate font-medium text-heading hover:underline">{row.original.name}</Link>
              <span className="tabular text-xs text-muted-foreground">{maskMobile(row.original.mobile)}{row.original.passNumber ? ` · ${row.original.passNumber}` : ''}</span>
            </div>
          </div>
        ),
      }),
      col.accessor('category', { header: 'Category', cell: ({ getValue }) => labelOf(STAFF_CATEGORY_LABELS, getValue()) }),
      col.display({
        id: 'flats',
        header: 'Assigned flats',
        cell: ({ row }) => (
          <div className="flex max-w-56 flex-wrap gap-1">
            {row.original.assignedFlats.length ? row.original.assignedFlats.slice(0, 4).map((f) => <Badge key={f.id}>{f.label}</Badge>) : <span className="text-xs text-muted-foreground">None</span>}
            {row.original.assignedFlats.length > 4 && <Badge>+{row.original.assignedFlats.length - 4}</Badge>}
          </div>
        ),
      }),
      col.display({ id: 'presence', header: 'Current status', cell: ({ row }) => <PresenceBadge staff={row.original} /> }),
      col.accessor('lastCheckInAt', { header: 'Last check-in', meta: { hideOnTablet: true }, cell: ({ getValue }) => (getValue() ? formatRelative(getValue()) : '—') }),
      col.accessor('status', { header: 'Account', meta: { hideOnTablet: true }, cell: ({ getValue }) => <StatusBadge status={getValue()} /> }),
    ],
    [],
  )

  return (
    <>
      <PageHeader
        title="Domestic help"
        description="Maids, cooks, drivers and other staff who work in the society. Attendance is recorded at the gate."
        actions={canCreate && <Button onClick={() => setCreating(true)}><Plus /> Register staff</Button>}
      />
      <TableToolbar showReset={list.hasActiveFilters} onReset={list.resetFilters}>
        <SearchInput value={list.q} onChange={list.setQ} placeholder="Search name, mobile or pass…" />
        <FilterSelect label="Category" value={list.filters.category} onChange={(v) => list.setFilter('category', v)} options={optionsFrom(STAFF_CATEGORY_LABELS)} />
        <FilterSelect label="Presence" value={list.filters.presence} onChange={(v) => list.setFilter('presence', v)} options={[{ value: 'INSIDE', label: 'Inside now' }, { value: 'OUTSIDE', label: 'Outside' }]} />
      </TableToolbar>
      <DataTable
        caption="Domestic staff"
        columns={columns}
        data={staff.data?.content}
        getRowId={(s) => s.id}
        isLoading={staff.isLoading}
        isFetching={staff.isFetching}
        error={staff.error}
        onRetry={() => staff.refetch()}
        filtered={list.hasActiveFilters}
        emptyTitle="No staff registered"
        emptyDescription="Register domestic staff so guards can check them in."
        onRowClick={(s) => navigate(`/society/domestic-help/${s.id}`)}
        renderCard={(s) => (
          <div className="flex items-center gap-3">
            <Avatar name={s.name} src={s.photoUrl} size="sm" />
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium text-heading">{s.name}</p>
              <p className="text-xs text-muted-foreground">{labelOf(STAFF_CATEGORY_LABELS, s.category)} · {s.assignedFlats.map((f) => f.label).join(', ') || 'No flats'}</p>
            </div>
            <PresenceBadge staff={s} />
          </div>
        )}
        pagination={staff.data && { page: staff.data.number, size: staff.data.size, totalElements: staff.data.totalElements, totalPages: staff.data.totalPages, onPageChange: list.setPage, onSizeChange: list.setSize }}
      />
      <StaffFormDialog staff={null} open={creating} onOpenChange={setCreating} />
    </>
  )
}
