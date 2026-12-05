import { Plus } from 'lucide-react'
import { useMemo } from 'react'
import { Link, useNavigate } from 'react-router'
import { PageHeader } from '@/components/layout/PageHeader'
import { columnHelper, type Columns } from '@/components/tables/columns'
import { DataTable } from '@/components/tables/DataTable'
import { FilterSelect, SearchInput, TableToolbar } from '@/components/tables/TableToolbar'
import { Button } from '@/components/ui/button'
import { useAccess } from '@/hooks/useAccess'
import { useListParams } from '@/hooks/useListParams'
import { ROLE_TYPE_LABELS, labelOf, optionsFrom } from '@/types/labels'
import { RoleKindBadge, RoleStatusBadge } from '../components/RoleBadges'
import { useRoles } from '../hooks'
import type { RoleScope, RoleStatus, RoleSummary, RoleType } from '../types'
import { roleKind, type RoleKind } from '../utils'

const col = columnHelper<RoleSummary>()

const KIND_OPTIONS = [
  { value: 'custom', label: 'Custom (this society)' },
  { value: 'template', label: 'Templates' },
  { value: 'builtIn', label: 'Built-in' },
]
const STATUS_OPTIONS = [
  { value: 'ACTIVE', label: 'Active' },
  { value: 'INACTIVE', label: 'Inactive' },
]

function RolesView({ scope }: { scope: RoleScope }) {
  const base = scope === 'platform' ? '/admin/roles' : '/society/roles'
  const list = useListParams()
  const navigate = useNavigate()
  const { can } = useAccess()
  const roles = useRoles(scope, {
    q: list.q || undefined,
    type: list.filters.type as RoleType | undefined,
    status: list.filters.status as RoleStatus | undefined,
  })
  const kind = list.filters.kind as RoleKind | undefined
  const rows = useMemo(() => (roles.data ?? []).filter((r) => !kind || roleKind(r) === kind), [roles.data, kind])
  const canCreate = scope === 'society' && can('ROLE_MANAGE')

  const columns = useMemo<Columns<RoleSummary>>(
    () => [
      col.accessor('name', {
        header: 'Role',
        cell: ({ row }) => (
          <div className="min-w-0 max-w-md">
            <Link to={`${base}/${row.original.code}`} className="block truncate font-medium text-heading hover:underline">
              {row.original.name}
            </Link>
            {row.original.description && <span className="line-clamp-1 text-xs text-muted-foreground">{row.original.description}</span>}
          </div>
        ),
      }),
      col.display({ id: 'kind', header: 'Kind', cell: ({ row }) => <RoleKindBadge role={row.original} /> }),
      col.accessor('type', { header: 'Used in', meta: { hideOnTablet: true }, cell: ({ getValue }) => labelOf(ROLE_TYPE_LABELS, getValue()) }),
      col.accessor('permissionCount', {
        header: 'Permissions',
        meta: { className: 'text-right' },
        cell: ({ getValue }) => <span className="tabular">{getValue()}</span>,
      }),
      col.accessor('memberCount', {
        header: scope === 'platform' ? 'People (all societies)' : 'People',
        meta: { className: 'text-right' },
        cell: ({ getValue }) => <span className="tabular">{getValue()}</span>,
      }),
      col.accessor('status', { header: 'Status', cell: ({ getValue }) => <RoleStatusBadge status={getValue()} /> }),
    ],
    [base, scope],
  )

  return (
    <>
      <PageHeader
        title={scope === 'platform' ? 'Role templates' : 'Roles & permissions'}
        description={
          scope === 'platform'
            ? 'Roles every society can use. A change to a template applies in all societies at once; societies copy a template to adapt it.'
            : 'What each role may do in this society. Templates are shared by all societies: copy one, or create your own role.'
        }
        actions={
          canCreate && (
            <Button asChild>
              <Link to="/society/roles/new"><Plus /> Create role</Link>
            </Button>
          )
        }
      />
      <TableToolbar showReset={list.hasActiveFilters} onReset={list.resetFilters}>
        <SearchInput value={list.q} onChange={list.setQ} placeholder="Search roles…" />
        {scope === 'society' && <FilterSelect label="Kind" value={list.filters.kind} onChange={(v) => list.setFilter('kind', v)} options={KIND_OPTIONS} />}
        <FilterSelect label="Used in" value={list.filters.type} onChange={(v) => list.setFilter('type', v)} options={optionsFrom(ROLE_TYPE_LABELS)} />
        <FilterSelect label="Status" value={list.filters.status} onChange={(v) => list.setFilter('status', v)} options={STATUS_OPTIONS} />
      </TableToolbar>
      <DataTable
        caption={scope === 'platform' ? 'Role templates' : 'Roles'}
        columns={columns}
        data={roles.data ? rows : undefined}
        getRowId={(r) => r.code}
        isLoading={roles.isLoading}
        isFetching={roles.isFetching}
        error={roles.error}
        onRetry={() => roles.refetch()}
        filtered={list.hasActiveFilters}
        emptyTitle="No roles found"
        emptyDescription={canCreate ? 'Create a role to give people exactly the access they need.' : undefined}
        onRowClick={(r) => navigate(`${base}/${r.code}`)}
        renderCard={(r) => (
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium text-heading">{r.name}</p>
              <p className="text-xs text-muted-foreground">
                {r.permissionCount} permissions · {r.memberCount} {r.memberCount === 1 ? 'person' : 'people'}
              </p>
            </div>
            <div className="flex flex-col items-end gap-1">
              <RoleKindBadge role={r} />
              {r.status !== 'ACTIVE' && <RoleStatusBadge status={r.status} />}
            </div>
          </div>
        )}
      />
    </>
  )
}

export function SocietyRolesPage() {
  return <RolesView scope="society" />
}

export function PlatformRolesPage() {
  return <RolesView scope="platform" />
}
