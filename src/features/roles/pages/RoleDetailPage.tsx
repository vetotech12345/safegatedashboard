import { Copy, History, Pencil, Power, PowerOff, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/feedback/ConfirmDialog'
import { DetailList } from '@/components/feedback/DetailList'
import { ErrorState, InlineAlert, ListSkeleton, PageSkeleton } from '@/components/feedback/States'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { useAccess } from '@/hooks/useAccess'
import { errorMessage } from '@/services/apiError'
import { ROLE_CATEGORY_LABELS, ROLE_TYPE_LABELS, labelOf } from '@/types/labels'
import { formatDateTime } from '@/utils/format'
import { PermissionMatrix } from '../components/PermissionMatrix'
import { RoleKindBadge, RoleStatusBadge } from '../components/RoleBadges'
import { DuplicateRoleDialog } from '../components/RoleDialogs'
import { RoleMembersCard } from '../components/RoleMembersCard'
import { useDeleteRole, usePermissionCatalog, useRole, useSetRoleStatus } from '../hooks'
import type { RoleScope } from '../types'
import { roleKind, scopesForRole } from '../utils'

function RoleDetailView({ scope }: { scope: RoleScope }) {
  const { code } = useParams()
  const navigate = useNavigate()
  const base = scope === 'platform' ? '/admin/roles' : '/society/roles'
  const { can } = useAccess()
  const role = useRole(scope, code)
  const catalog = usePermissionCatalog(scope)
  const setStatus = useSetRoleStatus(scope)
  const remove = useDeleteRole()
  const [dialog, setDialog] = useState<'copy' | 'status' | 'delete' | null>(null)
  const [onlyGranted, setOnlyGranted] = useState(true)

  if (role.isLoading) return <PageSkeleton />
  if (role.error || !role.data) return <ErrorState error={role.error} onRetry={() => role.refetch()} />
  const r = role.data
  const kind = roleKind(r)
  const active = r.status === 'ACTIVE'

  return (
    <>
      <PageHeader
        title={r.name}
        meta={
          <span className="flex flex-wrap gap-1.5">
            <RoleKindBadge role={r} />
            <RoleStatusBadge status={r.status} />
          </span>
        }
        description={r.description ?? undefined}
        backTo={base}
        backLabel={scope === 'platform' ? 'Role templates' : 'Roles'}
        actions={
          <>
            {r.can.edit && (
              <Button variant="outline" asChild>
                <Link to={`${base}/${r.code}/edit`}><Pencil /> Edit</Link>
              </Button>
            )}
            {r.can.duplicate && (
              <Button variant="outline" onClick={() => setDialog('copy')}><Copy /> Copy</Button>
            )}
            {r.can.changeStatus && (
              <Button variant="outline" onClick={() => setDialog('status')}>
                {active ? <><PowerOff /> Deactivate</> : <><Power /> Activate</>}
              </Button>
            )}
            {r.can.delete && (
              <Button variant="outline" onClick={() => setDialog('delete')}><Trash2 className="text-danger" /> Delete</Button>
            )}
            {scope === 'society' && can('AUDIT_VIEW') && (
              <Button variant="ghost" asChild>
                <Link to={`/society/audit?entityType=ROLE&entityId=${r.id}`}><History /> History</Link>
              </Button>
            )}
          </>
        }
      />

      <div className="mb-4 space-y-3">
        {!active && (
          <InlineAlert tone="warning" title="This role is inactive">
            People who have it keep the role but get none of its permissions until it is activated again.
          </InlineAlert>
        )}
        {kind === 'builtIn' && (
          <InlineAlert>Built-in role: its permissions are fixed so the mobile apps and administrators always work.</InlineAlert>
        )}
        {kind === 'template' && scope === 'society' && !r.can.edit && (
          <InlineAlert>
            A template shared by all societies and kept up to date by the platform team.{' '}
            {r.can.duplicate ? 'Copy it to make a version for this society.' : 'To change what it allows here, create your own role.'}
          </InlineAlert>
        )}
        {kind === 'template' && scope === 'platform' && (
          <InlineAlert tone="warning">Changes to this template apply in every society that uses it.</InlineAlert>
        )}
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Permissions</CardTitle>
                <CardDescription>{r.permissions.length} permissions. Hover a tick for what it allows.</CardDescription>
              </div>
              <div className="flex items-center gap-2">
                <Switch id="only-granted" checked={onlyGranted} onCheckedChange={setOnlyGranted} />
                <Label htmlFor="only-granted" className="font-normal">Only granted</Label>
              </div>
            </CardHeader>
            <CardContent>
              {catalog.isLoading ? (
                <ListSkeleton rows={6} />
              ) : catalog.error || !catalog.data ? (
                <ErrorState error={catalog.error} onRetry={() => catalog.refetch()} compact />
              ) : (
                <PermissionMatrix
                  catalog={catalog.data}
                  selected={r.permissions}
                  scopes={scopesForRole(r.type)}
                  onlySelected={onlyGranted}
                  caption={`Permissions of ${r.name}`}
                />
              )}
            </CardContent>
          </Card>
          {scope === 'society' && <RoleMembersCard role={r} />}
        </div>
        <Card className="h-fit">
          <CardHeader><CardTitle>About this role</CardTitle></CardHeader>
          <CardContent>
            <DetailList
              columns={1}
              items={[
                { label: 'Used in', value: labelOf(ROLE_TYPE_LABELS, r.type) },
                { label: 'Category', value: labelOf(ROLE_CATEGORY_LABELS, r.category) },
                { label: scope === 'platform' ? 'People (all societies)' : 'People in this society', value: r.memberCount },
                { label: 'Code', value: <code className="text-xs">{r.code}</code> },
                { label: 'Last changed', value: formatDateTime(r.updatedAt ?? r.createdAt) },
              ]}
            />
          </CardContent>
        </Card>
      </div>

      {r.can.duplicate && (
        <DuplicateRoleDialog
          role={r}
          open={dialog === 'copy'}
          onOpenChange={(o) => setDialog(o ? 'copy' : null)}
          onCreated={(created) => navigate(`/society/roles/${created.code}`)}
        />
      )}
      <ConfirmDialog
        open={dialog === 'status'}
        onOpenChange={(o) => setDialog(o ? 'status' : null)}
        title={active ? `Deactivate ${r.name}?` : `Activate ${r.name}?`}
        description={
          active
            ? `The ${r.memberCount} ${r.memberCount === 1 ? 'person' : 'people'} with this role keep it but lose its permissions with their next request.`
            : 'People who have this role get its permissions again with their next request.'
        }
        confirmLabel={active ? 'Deactivate' : 'Activate'}
        destructive={active}
        loading={setStatus.isPending}
        onConfirm={() =>
          setStatus.mutate(
            { code: r.code, status: active ? 'INACTIVE' : 'ACTIVE' },
            {
              onSuccess: (updated) => {
                toast.success(`${updated.name} ${updated.status === 'ACTIVE' ? 'activated' : 'deactivated'}`)
                setDialog(null)
              },
              onError: (e) => toast.error(errorMessage(e)),
            },
          )
        }
      />
      <ConfirmDialog
        open={dialog === 'delete'}
        onOpenChange={(o) => setDialog(o ? 'delete' : null)}
        title={`Delete ${r.name}?`}
        description="The role is removed for good. Only a role nobody has can be deleted; the audit log keeps its history."
        confirmLabel="Delete role"
        destructive
        loading={remove.isPending}
        onConfirm={() =>
          remove.mutate(r.code, {
            onSuccess: () => {
              toast.success(`${r.name} deleted`)
              setDialog(null)
              navigate(base)
            },
            onError: (e) => toast.error(errorMessage(e)),
          })
        }
      />
    </>
  )
}

export function SocietyRoleDetailPage() {
  return <RoleDetailView scope="society" />
}

export function PlatformRoleDetailPage() {
  return <RoleDetailView scope="platform" />
}
