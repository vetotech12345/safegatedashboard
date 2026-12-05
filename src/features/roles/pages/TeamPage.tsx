import { UserPlus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { PageHeader } from '@/components/layout/PageHeader'
import { columnHelper, type Columns } from '@/components/tables/columns'
import { DataTable } from '@/components/tables/DataTable'
import { FilterSelect, SearchInput, TableToolbar } from '@/components/tables/TableToolbar'
import { Avatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { useAccess } from '@/hooks/useAccess'
import { useListParams } from '@/hooks/useListParams'
import { maskMobile } from '@/utils/format'
import { RoleChip } from '../components/RoleBadges'
import { AssignRoleDialog, ManageRolesDialog } from '../components/RoleDialogs'
import { useRoles, useStaffMembers } from '../hooks'
import type { StaffMember } from '../types'

const col = columnHelper<StaffMember>()

/** Everyone holding a staff role in the society (committee, office staff, managers), with their roles. */
export function TeamPage() {
  const list = useListParams()
  const navigate = useNavigate()
  const { can, user } = useAccess()
  const staff = useStaffMembers({ q: list.q || undefined, role: list.filters.role, page: list.page, size: list.size })
  const roles = useRoles('society', { type: 'ADMIN' })
  const [managing, setManaging] = useState<StaffMember | null>(null)
  const [adding, setAdding] = useState(false)
  const canAssign = can('ROLE_ASSIGN')
  // Society Admins are appointed by the platform team; other refusals come from the server.
  const givable = (roles.data ?? []).filter((r) => r.status === 'ACTIVE' && (r.code !== 'SOCIETY_ADMIN' || can('PLATFORM_ADMIN_MANAGE')))

  const columns = useMemo<Columns<StaffMember>>(
    () => [
      col.accessor('name', {
        header: 'Person',
        cell: ({ row }) => (
          <div className="flex items-center gap-3">
            <Avatar name={row.original.name} size="sm" />
            <div className="min-w-0">
              <Link to={`/society/team/${row.original.userId}`} className="block truncate font-medium text-heading hover:underline">
                {row.original.name || 'Name not set'}
                {row.original.userId === user?.id && <span className="ml-1.5 text-xs font-normal text-muted-foreground">(you)</span>}
              </Link>
              <span className="tabular text-xs text-muted-foreground" aria-label="Mobile number (masked)">{maskMobile(row.original.mobile)}</span>
            </div>
          </div>
        ),
      }),
      col.display({
        id: 'roles',
        header: 'Roles',
        cell: ({ row }) => (
          <div className="flex flex-wrap gap-1.5">
            {row.original.roles.map((r) => <RoleChip key={r.code} name={r.name} active={r.active} custom={r.custom} />)}
          </div>
        ),
      }),
      col.display({
        id: 'actions',
        header: () => <span className="sr-only">Actions</span>,
        meta: { className: 'text-right' },
        cell: ({ row }) => (
          <div className="flex justify-end gap-1.5">
            {canAssign && row.original.userId !== user?.id && (
              <Button size="sm" variant="outline" onClick={(e) => { e.stopPropagation(); setManaging(row.original) }}>
                Manage roles
              </Button>
            )}
            <Button size="sm" variant="ghost" asChild>
              <Link to={`/society/team/${row.original.userId}`} onClick={(e) => e.stopPropagation()}>Access</Link>
            </Button>
          </div>
        ),
      }),
    ],
    [canAssign, user?.id],
  )

  return (
    <>
      <PageHeader
        title="Team & access"
        description="People with a staff role in this society and what they can do. Residents and guards use the mobile app and are managed on their own pages."
        actions={
          canAssign && (
            <Button onClick={() => setAdding(true)}>
              <UserPlus /> Give a role
            </Button>
          )
        }
      />
      <TableToolbar showReset={list.hasActiveFilters} onReset={list.resetFilters}>
        <SearchInput value={list.q} onChange={list.setQ} placeholder="Search name or mobile…" />
        <FilterSelect
          label="Role"
          value={list.filters.role}
          onChange={(v) => list.setFilter('role', v)}
          options={(roles.data ?? []).map((r) => ({ value: r.code, label: r.name }))}
          className="sm:w-56"
        />
      </TableToolbar>
      <DataTable
        caption="Team members"
        columns={columns}
        data={staff.data?.content}
        getRowId={(m) => m.userId}
        isLoading={staff.isLoading}
        isFetching={staff.isFetching}
        error={staff.error}
        onRetry={() => staff.refetch()}
        filtered={list.hasActiveFilters}
        emptyTitle="No team members yet"
        emptyDescription={canAssign ? 'Give someone a staff role, for example Treasurer or Helpdesk Manager.' : undefined}
        onRowClick={(m) => navigate(`/society/team/${m.userId}`)}
        pagination={staff.data && {
          page: staff.data.number,
          size: staff.data.size,
          totalElements: staff.data.totalElements,
          totalPages: staff.data.totalPages,
          onPageChange: list.setPage,
          onSizeChange: list.setSize,
        }}
        renderCard={(m) => (
          <div>
            <div className="flex items-center gap-3">
              <Avatar name={m.name} size="sm" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium text-heading">{m.name || 'Name not set'}</p>
                <p className="text-xs text-muted-foreground">{maskMobile(m.mobile)}</p>
              </div>
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5 pl-10">
              {m.roles.map((r) => <RoleChip key={r.code} name={r.name} active={r.active} custom={r.custom} />)}
            </div>
          </div>
        )}
      />

      <AssignRoleDialog open={adding} onOpenChange={setAdding} roles={givable} />
      {managing && (
        <ManageRolesDialog
          key={managing.userId}
          userId={managing.userId}
          name={managing.name}
          open
          onOpenChange={(o) => !o && setManaging(null)}
        />
      )}
    </>
  )
}
