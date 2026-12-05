import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { toast } from 'sonner'
import { ErrorState, InlineAlert, ListSkeleton } from '@/components/feedback/States'
import { FormField } from '@/components/forms/FormField'
import { applyServerErrors } from '@/components/forms/serverErrors'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/dialog'
import { Input, Label, Select, Textarea } from '@/components/ui/input'
import { Checkbox } from '@/components/ui/switch'
import { useAccess } from '@/hooks/useAccess'
import { errorMessage } from '@/services/apiError'
import { DEFAULT_COUNTRY_CODE } from '@/services/authService'
import { formatMobile } from '@/utils/format'
import { useAssignRole, useDuplicateRole, useSetUserRoles, useUserRoles } from '../hooks'
import { assignSchema, duplicateSchema, type DuplicateForm } from '../schemas'
import type { Role, RoleSummary, UserRole } from '../types'
import { RoleChip } from './RoleBadges'

/** Copies a role into a new custom role of the society (same permissions). */
export function DuplicateRoleDialog({ role, open, onOpenChange, onCreated }: {
  role: Pick<Role, 'code' | 'name' | 'description'>
  open: boolean
  onOpenChange: (o: boolean) => void
  onCreated?: (created: Role) => void
}) {
  const mutation = useDuplicateRole()
  const form = useForm<DuplicateForm>({ resolver: zodResolver(duplicateSchema) })
  useEffect(() => {
    if (open) form.reset({ name: `${role.name} (copy)`.slice(0, 80), description: role.description ?? '' })
  }, [open, role, form])
  const errors = form.formState.errors

  const submit = form.handleSubmit((v) =>
    mutation.mutate(
      { code: role.code, body: { name: v.name, description: v.description || null } },
      {
        onSuccess: (created) => {
          toast.success(`${created.name} created`, { description: 'It starts with the same permissions. Change them as you need.' })
          onOpenChange(false)
          onCreated?.(created)
        },
        onError: (e) => applyServerErrors(e, form.setError, ['name', 'description']),
      },
    ),
  )

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={`Copy ${role.name}`} description="Creates a custom role for this society with the same permissions. The original stays unchanged.">
        <form onSubmit={submit} noValidate className="space-y-4">
          <FormField label="Name of the new role" error={errors.name?.message} required>
            <Input {...form.register('name')} autoComplete="off" maxLength={80} />
          </FormField>
          <FormField label="Description" error={errors.description?.message} optional>
            <Textarea {...form.register('description')} rows={2} maxLength={200} />
          </FormField>
          <DialogFooter>
            <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" loading={mutation.isPending}>Create copy</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

const assignWithRoleSchema = assignSchema.extend({ roleCode: z.string().min(1, 'Choose a role') })
type AssignWithRoleForm = z.input<typeof assignWithRoleSchema>

/**
 * Gives a staff role to a person identified by mobile number. An existing account is reused (also a resident's);
 * a new number gets an account and can sign in with an OTP.
 */
export function AssignRoleDialog({ open, onOpenChange, role, roles }: {
  open: boolean
  onOpenChange: (o: boolean) => void
  /** The role to give. Without it the user picks one of `roles`. */
  role?: Pick<RoleSummary, 'code' | 'name'>
  roles?: Pick<RoleSummary, 'code' | 'name'>[]
}) {
  const mutation = useAssignRole()
  const form = useForm<AssignWithRoleForm>({ resolver: zodResolver(assignWithRoleSchema) })
  useEffect(() => {
    if (open) form.reset({ roleCode: role?.code ?? '', mobile: '', name: '', email: '' })
  }, [open, role, form])
  const errors = form.formState.errors

  const submit = form.handleSubmit((values) => {
    const v = assignWithRoleSchema.parse(values)
    const target = role ?? roles?.find((r) => r.code === v.roleCode)
    if (!target) return
    mutation.mutate(
      { code: target.code, body: { mobile: v.mobile, countryCode: DEFAULT_COUNTRY_CODE, name: v.name || null, email: v.email || null } },
      {
        onSuccess: (m) => {
          toast.success(`${m.name || formatMobile(m.mobile)} now has the ${target.name} role`, {
            description: 'They sign in to this dashboard with their mobile number. The change applies to their next request.',
          })
          onOpenChange(false)
        },
        onError: (e) => applyServerErrors(e, form.setError, ['mobile', 'name', 'email', 'roleCode'], { userId: 'mobile' }),
      },
    )
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title={role ? `Give the ${role.name} role` : 'Give a staff role'}
        description="Find the person by mobile number. Someone already in the society keeps their other roles."
      >
        <form onSubmit={submit} noValidate className="space-y-4">
          {!role && (
            <FormField label="Role" error={errors.roleCode?.message} required>
              <Select
                {...form.register('roleCode')}
                placeholder="Choose a role"
                options={(roles ?? []).map((r) => ({ value: r.code, label: r.name }))}
              />
            </FormField>
          )}
          <FormField label="Mobile number" error={errors.mobile?.message} required>
            <Input {...form.register('mobile')} type="tel" inputMode="numeric" placeholder="98765 43210" autoComplete="off" />
          </FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Full name" error={errors.name?.message} optional hint="Used when this number has no account yet.">
              <Input {...form.register('name')} autoComplete="off" />
            </FormField>
            <FormField label="Email" error={errors.email?.message} optional>
              <Input {...form.register('email')} type="email" />
            </FormField>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" loading={mutation.isPending}>Give role</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function lockedReason(role: UserRole): string {
  if (role.code === 'SOCIETY_ADMIN') return 'Only the platform team can appoint or remove a Society Admin.'
  return 'You can only take away roles whose permissions you have yourself.'
}

/**
 * Sets every staff role of one person in the society at once (PUT /users/{id}/roles). Roles the caller may not
 * take away stay ticked and locked; the backend applies the whole change or nothing.
 */
export function ManageRolesDialog({ userId, name, open, onOpenChange }: {
  userId: string
  name: string | null
  open: boolean
  onOpenChange: (o: boolean) => void
}) {
  const { user } = useAccess()
  const self = user?.id === userId
  const query = useUserRoles(userId, { enabled: open })
  const mutation = useSetUserRoles()
  const [picked, setPicked] = useState<Set<string> | null>(null)

  const held = useMemo(() => (query.data?.roles ?? []).filter((r) => r.type === 'ADMIN' && r.status === 'ACTIVE'), [query.data])
  const appRoles = (query.data?.roles ?? []).filter((r) => r.type !== 'ADMIN')
  const assignable = query.data?.assignable ?? []
  const current = picked ?? new Set(held.map((r) => r.code))
  const changed = held.some((r) => !current.has(r.code)) || [...current].some((c) => !held.some((r) => r.code === c))

  const close = (o: boolean) => {
    if (!o) setPicked(null)
    onOpenChange(o)
  }
  const toggle = (code: string, on: boolean) =>
    setPicked((prev) => {
      const next = new Set(prev ?? held.map((r) => r.code))
      if (on) next.add(code)
      else next.delete(code)
      return next
    })
  const save = () =>
    mutation.mutate(
      { userId, roles: [...current] },
      {
        onSuccess: () => {
          toast.success(`Roles of ${name || 'this person'} updated`, { description: 'The change applies to their next request.' })
          close(false)
        },
        onError: (e) => toast.error(errorMessage(e)),
      },
    )

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent title={`Roles of ${name || 'this person'}`} description="Staff roles decide what they can do in this dashboard. Ticked roles are the ones they will have.">
        {query.isLoading ? (
          <ListSkeleton rows={4} />
        ) : query.error ? (
          <ErrorState error={query.error} onRetry={() => query.refetch()} compact />
        ) : (
          <div className="space-y-4">
            {self && <InlineAlert tone="warning">You cannot change your own roles. Ask another administrator.</InlineAlert>}
            <fieldset className="space-y-2">
              <legend className="mb-1 text-sm font-medium text-heading">Staff roles</legend>
              {held.length === 0 && assignable.length === 0 && (
                <p className="text-sm text-muted-foreground">There are no roles you can give this person.</p>
              )}
              {held.map((r) => (
                <RoleOption
                  key={r.code}
                  id={`role-${r.code}`}
                  label={r.name}
                  checked={current.has(r.code)}
                  disabled={self || !r.removable}
                  hint={!r.roleActive ? 'This role is inactive and grants nothing.' : !r.removable && !self ? lockedReason(r) : undefined}
                  onChange={(on) => toggle(r.code, on)}
                />
              ))}
              {assignable.map((r) => (
                <RoleOption key={r.code} id={`role-${r.code}`} label={r.name} checked={current.has(r.code)} disabled={self} onChange={(on) => toggle(r.code, on)} />
              ))}
            </fieldset>
            {appRoles.length > 0 && (
              <div className="text-sm">
                <p className="mb-1 font-medium text-heading">Also in this society</p>
                <div className="flex flex-wrap gap-1.5">
                  {appRoles.map((r) => <RoleChip key={r.code} name={r.status === 'PENDING' ? `${r.name} (pending)` : r.name} active={r.roleActive} />)}
                </div>
                <p className="mt-1 text-xs text-muted-foreground">Resident and guard roles are managed on the Residents and Security Guards pages.</p>
              </div>
            )}
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => close(false)}>Cancel</Button>
          <Button onClick={save} disabled={self || !changed || !query.data} loading={mutation.isPending}>Save roles</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function RoleOption({ id, label, checked, disabled, hint, onChange }: {
  id: string
  label: string
  checked: boolean
  disabled?: boolean
  hint?: string
  onChange: (on: boolean) => void
}) {
  return (
    <div className="flex items-start gap-2">
      <Checkbox id={id} className="mt-0.5" checked={checked} disabled={disabled} onCheckedChange={(c) => onChange(c === true)} />
      <div>
        <Label htmlFor={id} className="font-normal">{label}</Label>
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </div>
    </div>
  )
}
