import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'
import { ErrorState, InlineAlert, NotAvailable, PageSkeleton } from '@/components/feedback/States'
import { FormField } from '@/components/forms/FormField'
import { applyServerErrors } from '@/components/forms/serverErrors'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input, Select, Textarea } from '@/components/ui/input'
import { useAccess } from '@/hooks/useAccess'
import { errorMessage } from '@/services/apiError'
import { rolesApi } from '../api'
import { PermissionMatrix } from '../components/PermissionMatrix'
import { useCreateRole, usePermissionCatalog, useRole, useRoles, useUpdateRole } from '../hooks'
import { roleSchema, type RoleForm } from '../schemas'
import type { PermissionCatalog, Role, RoleScope } from '../types'
import { inCatalogOrder } from '../utils'

function RoleFormView({ scope }: { scope: RoleScope }) {
  const { code } = useParams()
  const base = scope === 'platform' ? '/admin/roles' : '/society/roles'
  const catalog = usePermissionCatalog(scope)
  const role = useRole(scope, code)

  if (catalog.isLoading || (code && role.isLoading)) return <PageSkeleton />
  if (catalog.error || !catalog.data) return <ErrorState error={catalog.error} onRetry={() => catalog.refetch()} />
  if (code && (role.error || !role.data)) return <ErrorState error={role.error} onRetry={() => role.refetch()} />
  if (role.data && !role.data.can.edit) {
    return (
      <>
        <PageHeader title={`Edit ${role.data.name}`} backTo={`${base}/${role.data.code}`} backLabel={role.data.name} />
        <NotAvailable title="You cannot edit this role">
          Built-in roles never change, templates are edited by the platform team, and nobody edits a role they hold
          themselves or one with permissions they do not have.
        </NotAvailable>
      </>
    )
  }
  // Keyed by version: a newer version from the server starts a fresh form.
  return <RoleEditor key={role.data ? `${role.data.code}:${role.data.version}` : 'new'} scope={scope} catalog={catalog.data} role={role.data} />
}

function RoleEditor({ scope, catalog, role }: { scope: RoleScope; catalog: PermissionCatalog; role?: Role }) {
  const base = scope === 'platform' ? '/admin/roles' : '/society/roles'
  const navigate = useNavigate()
  const { permissions } = useAccess()
  // Super admins hold every society permission; in the platform view only they get here.
  const grantable = scope === 'platform' ? undefined : permissions
  const create = useCreateRole()
  const update = useUpdateRole(scope)
  const sources = useRoles('society', { type: 'ADMIN' }, { enabled: !role && scope === 'society' })
  const [startNote, setStartNote] = useState<string | null>(null)
  const form = useForm<RoleForm>({
    resolver: zodResolver(roleSchema),
    defaultValues: role
      ? { name: role.name, description: role.description ?? '', permissions: role.permissions }
      : { name: '', description: '', permissions: [] },
  })
  const errors = form.formState.errors

  const startFrom = async (sourceCode: string) => {
    setStartNote(null)
    if (!sourceCode) return
    try {
      const source = await rolesApi.get('society', sourceCode)
      const usable = source.permissions.filter((p) => !grantable || grantable.has(p))
      form.setValue('permissions', inCatalogOrder(catalog, usable), { shouldDirty: true, shouldValidate: true })
      const left = source.permissions.length - usable.length
      setStartNote(
        left > 0
          ? `Copied ${usable.length} permissions of ${source.name}. ${left} were left out because you do not have them yourself.`
          : `Copied the ${usable.length} permissions of ${source.name}.`,
      )
    } catch (e) {
      toast.error(errorMessage(e))
    }
  }

  const onError = (e: unknown) => applyServerErrors(e, form.setError, ['name', 'description', 'permissions'])
  const submit = form.handleSubmit((v) => {
    const body = { name: v.name, description: v.description || null, permissions: v.permissions }
    if (role) {
      update.mutate(
        { code: role.code, body: { ...body, version: role.version } },
        {
          onSuccess: (saved) => {
            toast.success(`${saved.name} saved`, { description: 'People with this role get the new permissions with their next request.' })
            navigate(`${base}/${saved.code}`)
          },
          onError,
        },
      )
    } else {
      create.mutate(body, {
        onSuccess: (created) => {
          toast.success(`${created.name} created`, { description: 'Give it to people from the role page.' })
          navigate(`${base}/${created.code}`)
        },
        onError,
      })
    }
  })

  return (
    <>
      <PageHeader
        title={role ? `Edit ${role.name}` : 'Create role'}
        description={role ? undefined : 'A custom role for this society. Choose exactly what people with this role may do.'}
        backTo={role ? `${base}/${role.code}` : base}
        backLabel={role ? role.name : 'Roles'}
      />
      {role && !role.custom && (
        <InlineAlert tone="warning" className="mb-4">
          This template is used by every society. Your changes apply to everyone who has the role, in all societies.
        </InlineAlert>
      )}
      <form onSubmit={submit} noValidate className="space-y-4">
        <Card>
          <CardHeader><CardTitle>Details</CardTitle></CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <FormField label="Role name" error={errors.name?.message} required>
              <Input {...form.register('name')} autoComplete="off" maxLength={80} placeholder="e.g. Gym Committee" />
            </FormField>
            {!role && scope === 'society' && (
              <FormField label="Start from" optional hint="Copies the permissions of another role. You can change them below.">
                <Select
                  defaultValue=""
                  onChange={(e) => void startFrom(e.target.value)}
                  placeholder="Empty role"
                  options={(sources.data ?? []).map((r) => ({ value: r.code, label: r.name }))}
                />
              </FormField>
            )}
            <FormField label="Description" error={errors.description?.message} optional className="sm:col-span-2">
              <Textarea {...form.register('description')} rows={2} maxLength={200} placeholder="What people with this role do" />
            </FormField>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Permissions</CardTitle>
              <CardDescription>
                Choosing an action also chooses View for that module. Greyed-out boxes are permissions you do not have
                yourself, so you cannot give them.
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {startNote && <InlineAlert>{startNote}</InlineAlert>}
            {errors.permissions?.message && (
              <p className="text-sm font-medium text-danger" role="alert">{errors.permissions.message}</p>
            )}
            <Controller
              control={form.control}
              name="permissions"
              render={({ field }) => (
                <PermissionMatrix
                  catalog={catalog}
                  selected={field.value}
                  onChange={field.onChange}
                  grantable={grantable}
                  caption="Permissions of the role"
                />
              )}
            />
          </CardContent>
        </Card>

        <div className="sticky bottom-0 z-10 -mx-1 flex justify-end gap-2 border-t border-border bg-background/95 px-1 py-3 backdrop-blur">
          <Button variant="outline" onClick={() => navigate(role ? `${base}/${role.code}` : base)}>Cancel</Button>
          <Button type="submit" loading={create.isPending || update.isPending}>{role ? 'Save changes' : 'Create role'}</Button>
        </div>
      </form>
    </>
  )
}

export function SocietyRoleFormPage() {
  return <RoleFormView scope="society" />
}

export function PlatformRoleFormPage() {
  return <RoleFormView scope="platform" />
}
