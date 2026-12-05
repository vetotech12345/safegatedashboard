import { DoorClosed, MoreHorizontal, Pencil, Power, Route, ShieldPlus, TriangleAlert } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/feedback/ConfirmDialog'
import { StatusBadge } from '@/components/feedback/StatusBadge'
import { PageHeader } from '@/components/layout/PageHeader'
import { columnHelper, type Columns } from '@/components/tables/columns'
import { DataTable } from '@/components/tables/DataTable'
import { FilterSelect, SearchInput, TableToolbar } from '@/components/tables/TableToolbar'
import { Avatar } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { useAccess } from '@/hooks/useAccess'
import { useListParams } from '@/hooks/useListParams'
import { errorMessage } from '@/services/apiError'
import type { ActiveStatus } from '@/types/api'
import { GUARD_PERMISSION_LABELS } from '@/types/labels'
import { maskMobile } from '@/utils/format'
import { AssignGateDialog, CreateGuardDialog, EditGuardDialog } from '../components/GuardDialogs'
import { useGuards, useUpdateGuardStatus } from '../hooks'
import type { Guard } from '../types'

const col = columnHelper<Guard>()

export function DutyBadge({ guard }: { guard: Guard }) {
  if (guard.status !== 'ACTIVE') return <Badge tone="neutral">Inactive</Badge>
  return guard.onDuty ? <Badge tone="success" dot>On duty</Badge> : <Badge tone="neutral" dot>Off duty</Badge>
}

export function AssignmentCell({ guard }: { guard: Guard }) {
  if (!guard.assignment) {
    return (
      <Badge tone="warning" title="Assign a gate before this guard signs in to the app">
        <TriangleAlert className="size-3" /> No gate assigned
      </Badge>
    )
  }
  return (
    <span className="block">
      <span className="block text-heading">{guard.assignment.gate.name}</span>
      <span className="text-xs text-muted-foreground">{guard.assignment.shiftLabel ?? 'No shift set'}</span>
    </span>
  )
}

export function GuardsPage() {
  const list = useListParams({ sort: 'createdAt,desc' })
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const guards = useGuards({ q: list.q || undefined, status: list.filters.status as ActiveStatus | undefined, page: list.page, size: list.size, sort: list.sort })
  const statusMutation = useUpdateGuardStatus()
  const [editing, setEditing] = useState<Guard | null>(null)
  const [assigning, setAssigning] = useState<Guard | null>(null)
  const [toggling, setToggling] = useState<Guard | null>(null)
  const { can } = useAccess()
  const canCreate = can('GUARD_CREATE')
  const canEdit = can('GUARD_EDIT')
  const canAssign = can('GUARD_ASSIGN')
  const creating = searchParams.get('new') === '1'
  const setCreating = (open: boolean) =>
    setSearchParams((p) => { const n = new URLSearchParams(p); if (open) n.set('new', '1'); else n.delete('new'); return n }, { replace: true })

  const columns = useMemo<Columns<Guard>>(
    () => [
      col.accessor('name', {
        header: 'Guard',
        cell: ({ row }) => (
          <div className="flex items-center gap-3">
            <Avatar name={row.original.name} size="sm" />
            <div className="min-w-0">
              <Link to={`/society/guards/${row.original.id}`} className="block truncate font-medium text-heading hover:underline">{row.original.name}</Link>
              <span className="tabular text-xs text-muted-foreground">{maskMobile(row.original.mobile)}{row.original.employeeCode ? ` · ${row.original.employeeCode}` : ''}</span>
            </div>
          </div>
        ),
      }),
      col.display({ id: 'assignment', header: 'Gate & shift', cell: ({ row }) => <AssignmentCell guard={row.original} /> }),
      col.display({ id: 'duty', header: 'Duty', cell: ({ row }) => <DutyBadge guard={row.original} /> }),
      col.accessor('permissions', {
        header: 'Permissions',
        meta: { hideOnTablet: true },
        cell: ({ row }) => (
          <div className="flex flex-wrap gap-1">
            {row.original.permissions.length ? row.original.permissions.map((p) => <Badge key={p}>{GUARD_PERMISSION_LABELS[p]}</Badge>) : <span className="text-xs text-muted-foreground">None</span>}
          </div>
        ),
      }),
      col.accessor('status', { header: 'Status', meta: { sortField: 'status' }, cell: ({ getValue }) => <StatusBadge status={getValue()} /> }),
      col.display({
        id: 'actions',
        header: () => <span className="sr-only">Actions</span>,
        meta: { className: 'text-right' },
        cell: ({ row }) => (canEdit || canAssign) && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${row.original.name}`}><MoreHorizontal /></Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              {canEdit && <DropdownMenuItem onSelect={() => setEditing(row.original)}><Pencil /> Edit</DropdownMenuItem>}
              {canAssign && <DropdownMenuItem onSelect={() => setAssigning(row.original)} disabled={row.original.status !== 'ACTIVE'}><Route /> {row.original.assignment ? 'Reassign gate' : 'Assign gate'}</DropdownMenuItem>}
              {canEdit && <DropdownMenuItem onSelect={() => setToggling(row.original)} destructive={row.original.status === 'ACTIVE'}><Power /> {row.original.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}</DropdownMenuItem>}
            </DropdownMenuContent>
          </DropdownMenu>
        ),
      }),
    ],
    [canEdit, canAssign],
  )

  return (
    <>
      <PageHeader
        title="Security guards"
        description="Register guards, set their gate permissions and assign gates and shifts."
        actions={
          <>
            <Button variant="outline" asChild><Link to="/society/gates"><DoorClosed /> Manage gates</Link></Button>
            {canCreate && <Button onClick={() => setCreating(true)}><ShieldPlus /> Add guard</Button>}
          </>
        }
      />
      <TableToolbar showReset={list.hasActiveFilters} onReset={list.resetFilters}>
        <SearchInput value={list.q} onChange={list.setQ} placeholder="Search name, mobile or code…" />
        <FilterSelect label="Status" value={list.filters.status} onChange={(v) => list.setFilter('status', v)} options={[{ value: 'ACTIVE', label: 'Active' }, { value: 'INACTIVE', label: 'Inactive' }]} />
      </TableToolbar>
      <DataTable
        caption="Security guards"
        columns={columns}
        data={guards.data?.content}
        getRowId={(g) => g.id}
        isLoading={guards.isLoading}
        isFetching={guards.isFetching}
        error={guards.error}
        onRetry={() => guards.refetch()}
        sort={list.sort}
        onSortChange={list.setSort}
        filtered={list.hasActiveFilters}
        emptyTitle="No guards yet"
        emptyDescription="Add your security staff and assign them to gates."
        onRowClick={(g) => navigate(`/society/guards/${g.id}`)}
        renderCard={(g) => (
          <div className="flex items-start gap-3">
            <Avatar name={g.name} size="sm" />
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium text-heading">{g.name}</p>
              <div className="mt-1 text-sm"><AssignmentCell guard={g} /></div>
            </div>
            <DutyBadge guard={g} />
          </div>
        )}
        pagination={guards.data && { page: guards.data.number, size: guards.data.size, totalElements: guards.data.totalElements, totalPages: guards.data.totalPages, onPageChange: list.setPage, onSizeChange: list.setSize }}
      />

      <CreateGuardDialog open={creating && canCreate} onOpenChange={setCreating} />
      {editing && <EditGuardDialog guard={editing} open onOpenChange={(o) => !o && setEditing(null)} />}
      {assigning && <AssignGateDialog guard={assigning} open onOpenChange={(o) => !o && setAssigning(null)} />}
      <ConfirmDialog
        open={!!toggling}
        onOpenChange={(o) => !o && setToggling(null)}
        title={toggling?.status === 'ACTIVE' ? `Deactivate ${toggling?.name}?` : `Activate ${toggling?.name}?`}
        description={toggling?.status === 'ACTIVE' ? 'Inactive guards lose all gate access in the mobile app immediately.' : 'The guard can use the guard app again.'}
        confirmLabel={toggling?.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}
        destructive={toggling?.status === 'ACTIVE'}
        reasonLabel="Reason"
        loading={statusMutation.isPending}
        onConfirm={(reason) =>
          toggling &&
          statusMutation.mutate(
            { id: toggling.id, body: { status: toggling.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE', reason: reason || null } },
            { onSuccess: () => { toast.success('Guard updated'); setToggling(null) }, onError: (e) => toast.error(errorMessage(e)) },
          )
        }
      />
    </>
  )
}
