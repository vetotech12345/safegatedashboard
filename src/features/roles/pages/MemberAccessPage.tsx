import { UserCog } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router'
import { ErrorState, InlineAlert, ListSkeleton, PageSkeleton } from '@/components/feedback/States'
import { StatusBadge } from '@/components/feedback/StatusBadge'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useAccess } from '@/hooks/useAccess'
import { ROLE_TYPE_LABELS, labelOf } from '@/types/labels'
import { formatDate, formatMobile } from '@/utils/format'
import { PermissionMatrix } from '../components/PermissionMatrix'
import { RoleChip } from '../components/RoleBadges'
import { ManageRolesDialog } from '../components/RoleDialogs'
import { usePermissionCatalog, useUserPermissions, useUserRoles } from '../hooks'
import type { PermissionScope } from '../types'

const ALL_SCOPES: PermissionScope[] = ['SOCIETY', 'RESIDENT_APP', 'GUARD_APP']

/** One person's roles in the society and everything those roles let them do, with the role behind each permission. */
export function MemberAccessPage() {
  const { userId } = useParams()
  const { can, user } = useAccess()
  const roles = useUserRoles(userId)
  const permissions = useUserPermissions(userId)
  const catalog = usePermissionCatalog('society')
  const [managing, setManaging] = useState(false)
  const notes = useMemo(
    () => Object.fromEntries((permissions.data?.permissions ?? []).map((p) => [p.code, `from ${p.grantedBy.join(', ')}`])),
    [permissions.data],
  )

  if (roles.isLoading) return <PageSkeleton />
  if (roles.error || !roles.data) return <ErrorState error={roles.error} onRetry={() => roles.refetch()} />
  const person = roles.data
  const self = person.userId === user?.id

  return (
    <>
      <PageHeader
        title={person.name || 'Name not set'}
        description={formatMobile(person.mobile)}
        backTo="/society/team"
        backLabel="Team & access"
        actions={
          can('ROLE_ASSIGN') && !self && (
            <Button variant="outline" onClick={() => setManaging(true)}>
              <UserCog /> Manage roles
            </Button>
          )
        }
      />
      {person.superAdmin && (
        <InlineAlert className="mb-4">Platform super admin: has every permission in every society, whatever the roles below.</InlineAlert>
      )}

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="h-fit">
          <CardHeader>
            <div>
              <CardTitle>Roles in this society</CardTitle>
              <CardDescription>Permissions add up across roles. An inactive role grants nothing.</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            {person.roles.length === 0 ? (
              <p className="text-sm text-muted-foreground">No current roles.</p>
            ) : (
              <ul className="divide-y divide-border">
                {person.roles.map((r) => (
                  <li key={r.code} className="flex items-start justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                    <div className="min-w-0">
                      <Link to={`/society/roles/${r.code}`} className="hover:underline">
                        <RoleChip name={r.name} active={r.roleActive} custom={r.custom} />
                      </Link>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {labelOf(ROLE_TYPE_LABELS, r.type)} · since {formatDate(r.since)}
                      </p>
                    </div>
                    {r.status !== 'ACTIVE' && <StatusBadge status={r.status} />}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card className="xl:col-span-2">
          <CardHeader>
            <div>
              <CardTitle>What they can do</CardTitle>
              <CardDescription>Effective permissions in this society. Hover a tick to see which role gives it.</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            {permissions.isLoading || catalog.isLoading ? (
              <ListSkeleton rows={6} />
            ) : permissions.error || catalog.error || !permissions.data || !catalog.data ? (
              <ErrorState error={permissions.error ?? catalog.error} onRetry={() => { void permissions.refetch(); void catalog.refetch() }} compact />
            ) : permissions.data.permissions.length === 0 ? (
              <p className="text-sm text-muted-foreground">No permissions in this society.</p>
            ) : (
              <PermissionMatrix
                catalog={catalog.data}
                selected={permissions.data.permissions.map((p) => p.code)}
                scopes={ALL_SCOPES}
                onlySelected
                notes={notes}
                caption={`Permissions of ${person.name || 'this person'}`}
              />
            )}
          </CardContent>
        </Card>
      </div>

      {managing && <ManageRolesDialog userId={person.userId} name={person.name} open onOpenChange={setManaging} />}
    </>
  )
}
