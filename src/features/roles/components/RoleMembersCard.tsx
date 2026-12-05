import { UserMinus, UserPlus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/feedback/ConfirmDialog'
import { StatusBadge } from '@/components/feedback/StatusBadge'
import { columnHelper, type Columns } from '@/components/tables/columns'
import { DataTable } from '@/components/tables/DataTable'
import { SearchInput } from '@/components/tables/TableToolbar'
import { Avatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useAccess } from '@/hooks/useAccess'
import { errorMessage } from '@/services/apiError'
import { formatDate, maskMobile } from '@/utils/format'
import { useRoleMembers, useUnassignRole } from '../hooks'
import type { Role, RoleMember } from '../types'
import { AssignRoleDialog } from './RoleDialogs'

const col = columnHelper<RoleMember>()

/** People holding the role in the selected society, with "give" and "take away" for staff roles. */
export function RoleMembersCard({ role }: { role: Role }) {
  const { user, can } = useAccess()
  const [q, setQ] = useState('')
  const [page, setPage] = useState(0)
  const members = useRoleMembers(role.code, { q: q || undefined, page, size: 10 })
  const unassign = useUnassignRole()
  const [assigning, setAssigning] = useState(false)
  const [removing, setRemoving] = useState<RoleMember | null>(null)
  const staffRole = role.type === 'ADMIN'
  const canRemove = staffRole && can('ROLE_ASSIGN')

  const columns = useMemo<Columns<RoleMember>>(
    () => [
      col.accessor('name', {
        header: 'Person',
        cell: ({ row }) => (
          <div className="flex items-center gap-3">
            <Avatar name={row.original.name} size="sm" />
            <div className="min-w-0">
              {staffRole ? (
                <Link to={`/society/team/${row.original.userId}`} className="block truncate font-medium text-heading hover:underline">
                  {row.original.name || 'Name not set'}
                </Link>
              ) : (
                <span className="block truncate font-medium text-heading">{row.original.name || 'Name not set'}</span>
              )}
              <span className="tabular text-xs text-muted-foreground" aria-label="Mobile number (masked)">{maskMobile(row.original.mobile)}</span>
            </div>
          </div>
        ),
      }),
      col.accessor('since', { header: 'Since', meta: { hideOnTablet: true }, cell: ({ getValue }) => formatDate(getValue()) }),
      col.accessor('status', { header: 'Status', cell: ({ getValue }) => <StatusBadge status={getValue()} /> }),
      col.display({
        id: 'actions',
        header: () => <span className="sr-only">Actions</span>,
        meta: { className: 'text-right' },
        cell: ({ row }) =>
          canRemove && row.original.userId !== user?.id ? (
            <Button size="sm" variant="ghost" onClick={() => setRemoving(row.original)}>
              <UserMinus className="text-danger" /> Remove
            </Button>
          ) : null,
      }),
    ],
    [staffRole, canRemove, user?.id],
  )

  return (
    <Card>
      <CardHeader className="flex-wrap gap-3">
        <div className="min-w-0 flex-1">
          <CardTitle>People with this role</CardTitle>
          <CardDescription>
            {staffRole
              ? 'Changes apply to their next request in the app or dashboard.'
              : 'Residents and guards are added and removed on the Residents and Security Guards pages.'}
          </CardDescription>
        </div>
        {role.can.assign && (
          <Button size="sm" onClick={() => setAssigning(true)}>
            <UserPlus /> Give this role
          </Button>
        )}
      </CardHeader>
      <div className="space-y-3 p-4 pt-3">
        <SearchInput value={q} onChange={(v) => { setQ(v); setPage(0) }} placeholder="Search name or mobile…" label="Search people with this role" />
        <DataTable
          caption={`People with the ${role.name} role`}
          columns={columns}
          data={members.data?.content}
          getRowId={(m) => m.userId}
          isLoading={members.isLoading}
          isFetching={members.isFetching}
          error={members.error}
          onRetry={() => members.refetch()}
          filtered={!!q}
          emptyTitle="Nobody has this role yet"
          emptyDescription={role.can.assign ? 'Give the role to someone to let them use these permissions.' : undefined}
          pagination={members.data && {
            page: members.data.number,
            size: members.data.size,
            totalElements: members.data.totalElements,
            totalPages: members.data.totalPages,
            onPageChange: setPage,
          }}
          renderCard={(m) => (
            <div className="flex items-center gap-3">
              <Avatar name={m.name} size="sm" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium text-heading">{m.name || 'Name not set'}</p>
                <p className="text-xs text-muted-foreground">{maskMobile(m.mobile)} · since {formatDate(m.since)}</p>
              </div>
              {canRemove && m.userId !== user?.id && (
                <Button size="sm" variant="ghost" aria-label={`Remove ${m.name ?? 'this person'}`} onClick={() => setRemoving(m)}>
                  <UserMinus className="text-danger" />
                </Button>
              )}
            </div>
          )}
        />
      </div>

      <AssignRoleDialog open={assigning} onOpenChange={setAssigning} role={role} />
      <ConfirmDialog
        open={!!removing}
        onOpenChange={(o) => !o && setRemoving(null)}
        title={`Remove the ${role.name} role from ${removing?.name || 'this person'}?`}
        description="They lose the permissions of this role with their next request. Their other roles stay."
        confirmLabel="Remove role"
        destructive
        loading={unassign.isPending}
        onConfirm={() =>
          removing &&
          unassign.mutate(
            { code: role.code, userId: removing.userId },
            {
              onSuccess: () => {
                toast.success(`${role.name} role removed from ${removing.name || 'this person'}`)
                setRemoving(null)
              },
              onError: (e) => toast.error(errorMessage(e)),
            },
          )
        }
      />
    </Card>
  )
}
