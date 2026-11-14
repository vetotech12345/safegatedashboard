import { MoreHorizontal, UserMinus, UserPlus, UserX } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/feedback/ConfirmDialog'
import { EmptyState, ErrorState, ListSkeleton } from '@/components/feedback/States'
import { StatusBadge } from '@/components/feedback/StatusBadge'
import { Avatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useAccess } from '@/hooks/useAccess'
import { errorMessage } from '@/services/apiError'
import { formatDate, formatMobile } from '@/utils/format'
import { useRemoveSocietyAdmin, useSocietyAdmins, useUpdateUserStatus } from '../hooks'
import type { SocietyMember } from '../types'
import { AddAdminDialog } from './SocietyDialogs'

/**
 * Society administrators of one society. Society admins can see the list; only super admins can
 * assign, remove, or (de)activate accounts (backend: PLATFORM_ADMIN_MANAGE / PLATFORM_USER_STATUS).
 */
export function AdminList({ societyId, societyName }: { societyId: string; societyName: string }) {
  const { isSuperAdmin, user } = useAccess()
  const admins = useSocietyAdmins(societyId)
  const remove = useRemoveSocietyAdmin(societyId)
  const userStatus = useUpdateUserStatus()
  const [adding, setAdding] = useState(false)
  const [removing, setRemoving] = useState<SocietyMember | null>(null)
  const [deactivating, setDeactivating] = useState<SocietyMember | null>(null)

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Society administrators</CardTitle>
          <CardDescription>People who manage {societyName} in this dashboard.</CardDescription>
        </div>
        {isSuperAdmin && (
          <Button size="sm" onClick={() => setAdding(true)}>
            <UserPlus /> Assign admin
          </Button>
        )}
      </CardHeader>
      <div className="pb-2 pt-3">
        {admins.isLoading ? (
          <ListSkeleton rows={2} />
        ) : admins.error ? (
          <ErrorState error={admins.error} onRetry={() => admins.refetch()} compact />
        ) : !admins.data?.length ? (
          <EmptyState title="No administrator assigned" description={isSuperAdmin ? 'Assign one so the society can be managed.' : undefined} className="py-8" />
        ) : (
          <ul className="divide-y divide-border">
            {admins.data.map((m) => (
              <li key={m.userId} className="flex items-center gap-3 px-5 py-3">
                <Avatar name={m.name} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-heading">
                    {m.name} {m.userId === user?.id && <span className="text-xs font-normal text-muted-foreground">(you)</span>}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {formatMobile(m.mobile)}
                    {m.email ? ` · ${m.email}` : ''} · since {formatDate(m.since)}
                  </p>
                </div>
                <StatusBadge status={m.status} />
                {isSuperAdmin && (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${m.name}`}>
                        <MoreHorizontal />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent>
                      <DropdownMenuItem onSelect={() => setDeactivating(m)}>
                        <UserX /> {m.status === 'ACTIVE' ? 'Deactivate account' : 'Activate account'}
                      </DropdownMenuItem>
                      <DropdownMenuItem destructive onSelect={() => setRemoving(m)}>
                        <UserMinus /> Remove from society
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      <AddAdminDialog societyId={societyId} societyName={societyName} open={adding} onOpenChange={setAdding} />
      <ConfirmDialog
        open={!!removing}
        onOpenChange={(o) => !o && setRemoving(null)}
        title={`Remove ${removing?.name ?? ''}?`}
        description={`They will no longer be able to manage ${societyName}. Their account stays active.`}
        confirmLabel="Remove administrator"
        destructive
        loading={remove.isPending}
        onConfirm={() =>
          removing &&
          remove.mutate(removing.userId, {
            onSuccess: () => {
              toast.success(`${removing.name} removed from ${societyName}`)
              setRemoving(null)
            },
            onError: (e) => toast.error(errorMessage(e)),
          })
        }
      />
      <ConfirmDialog
        open={!!deactivating}
        onOpenChange={(o) => !o && setDeactivating(null)}
        title={deactivating?.status === 'ACTIVE' ? `Deactivate ${deactivating?.name}'s account?` : `Activate ${deactivating?.name}'s account?`}
        description={
          deactivating?.status === 'ACTIVE'
            ? 'The account is blocked in every society and all of their sessions end immediately.'
            : 'The person can sign in again with their mobile number.'
        }
        confirmLabel={deactivating?.status === 'ACTIVE' ? 'Deactivate account' : 'Activate account'}
        destructive={deactivating?.status === 'ACTIVE'}
        reasonLabel="Reason"
        loading={userStatus.isPending}
        onConfirm={(reason) =>
          deactivating &&
          userStatus.mutate(
            { userId: deactivating.userId, status: deactivating.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE', reason },
            {
              onSuccess: () => {
                toast.success('Account updated')
                setDeactivating(null)
              },
              onError: (e) => toast.error(errorMessage(e)),
            },
          )
        }
      />
    </Card>
  )
}
