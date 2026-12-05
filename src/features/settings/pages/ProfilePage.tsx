import { zodResolver } from '@hookform/resolvers/zod'
import { useQueryClient } from '@tanstack/react-query'
import { FlaskConical, LogOut, Monitor, Moon, ShieldCheck, Sun } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'
import { FormField } from '@/components/forms/FormField'
import { applyServerErrors } from '@/components/forms/serverErrors'
import { ConfirmDialog } from '@/components/feedback/ConfirmDialog'
import { DetailList } from '@/components/feedback/DetailList'
import { ErrorState, InlineAlert, ListSkeleton } from '@/components/feedback/States'
import { PageHeader } from '@/components/layout/PageHeader'
import { Avatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { env } from '@/config/env'
import { profileSchema, type ProfileForm } from '@/features/auth/schemas'
import { signOut } from '@/features/auth/session'
import { useNotificationPreferences, useUpdateNotificationPreferences } from '@/features/notifications/hooks'
import { useAccess } from '@/hooks/useAccess'
import { useListParams } from '@/hooks/useListParams'
import { errorMessage } from '@/services/apiError'
import { authService } from '@/services/authService'
import { useAuthStore } from '@/store/authStore'
import { useUiStore, type ThemePreference } from '@/store/uiStore'
import { NOTIFICATION_TYPE_LABELS, labelOf } from '@/types/labels'
import { cn } from '@/utils/cn'
import { formatMobile } from '@/utils/format'
import { adminMemberships, roleLabel } from '@/utils/permissions'

function ProfileTab() {
  const { user, societyId } = useAccess()
  const setUser = useAuthStore((s) => s.setUser)
  const form = useForm<ProfileForm>({ resolver: zodResolver(profileSchema), defaultValues: { name: user?.name ?? '', email: user?.email ?? '' } })
  const [saving, setSaving] = useState(false)
  if (!user) return null
  const submit = form.handleSubmit(async (v) => {
    setSaving(true)
    try {
      const updated = await authService.updateProfile({ name: v.name, email: v.email || null })
      setUser(updated)
      form.reset({ name: updated.name ?? '', email: updated.email ?? '' })
      toast.success('Profile updated')
    } catch (e) {
      applyServerErrors(e, form.setError, ['name', 'email'])
    } finally {
      setSaving(false)
    }
  })
  return (
    <form onSubmit={submit} noValidate>
      <Card className="max-w-2xl">
        <CardHeader>
          <div className="flex items-center gap-4">
            <Avatar name={user.name} src={user.avatarUrl} size="lg" />
            <div>
              <CardTitle>{user.name || 'Administrator'}</CardTitle>
              <CardDescription>{roleLabel(user, societyId)}</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <FormField label="Full name" error={form.formState.errors.name?.message} required>
            <Input {...form.register('name')} autoComplete="name" />
          </FormField>
          <FormField label="Email" error={form.formState.errors.email?.message} optional>
            <Input type="email" {...form.register('email')} autoComplete="email" />
          </FormField>
          <DetailList
            items={[
              { label: 'Mobile number', value: formatMobile(user.mobile, user.countryCode) },
              { label: 'Sign-in method', value: 'Mobile number + one-time code' },
              { label: 'Societies', value: adminMemberships(user).map((m) => m.societyName).join(', ') || (user.roles.includes('SUPER_ADMIN') ? 'All (platform administrator)' : '—'), full: true },
            ]}
          />
          <p className="text-xs text-muted-foreground">The mobile number is managed by a platform administrator; roles by the administrators of each society.</p>
        </CardContent>
        <CardFooter className="justify-end">
          <Button type="submit" loading={saving} disabled={!form.formState.isDirty}>Save profile</Button>
        </CardFooter>
      </Card>
    </form>
  )
}

function NotificationsTab() {
  const prefs = useNotificationPreferences()
  if (prefs.isLoading) return <Card className="max-w-2xl"><ListSkeleton rows={5} /></Card>
  if (prefs.error || !prefs.data) return <Card className="max-w-2xl"><ErrorState error={prefs.error} onRetry={() => prefs.refetch()} /></Card>
  return <PreferencesForm key={prefs.dataUpdatedAt} saved={prefs.data} />
}

function PreferencesForm({ saved }: { saved: Record<string, boolean> }) {
  const update = useUpdateNotificationPreferences()
  const [draft, setDraft] = useState<Record<string, boolean>>(saved)
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved)
  return (
    <Card className="max-w-2xl">
      <CardHeader>
        <div>
          <CardTitle>Push notification preferences</CardTitle>
          <CardDescription>Stored on your account and used by the mobile app's push notifications.</CardDescription>
        </div>
      </CardHeader>
      <CardContent className="divide-y divide-border p-0 px-5">
        {Object.keys(draft).map((type) => {
          const locked = type === 'VISITOR_APPROVAL_REQUEST'
          return (
            <label key={type} className="flex items-center justify-between gap-4 py-3">
              <span>
                <span className="block text-sm font-medium text-heading">{labelOf(NOTIFICATION_TYPE_LABELS, type)}</span>
                {locked && <span className="text-xs text-muted-foreground">Always on: gate entry depends on it</span>}
              </span>
              <Switch checked={draft[type]} disabled={locked} onCheckedChange={(c) => setDraft((d) => ({ ...d, [type]: c }))} aria-label={labelOf(NOTIFICATION_TYPE_LABELS, type)} />
            </label>
          )
        })}
      </CardContent>
      <CardFooter className="justify-end">
        <Button disabled={!dirty} loading={update.isPending} onClick={() => update.mutate(draft, { onSuccess: () => toast.success('Preferences saved'), onError: (e) => toast.error(errorMessage(e)) })}>
          Save preferences
        </Button>
      </CardFooter>
    </Card>
  )
}

function AppearanceTab() {
  const theme = useUiStore((s) => s.theme)
  const setTheme = useUiStore((s) => s.setTheme)
  const compact = useUiStore((s) => s.compactTables)
  const setCompact = useUiStore((s) => s.setCompactTables)
  const options: { value: ThemePreference; label: string; icon: typeof Sun }[] = [
    { value: 'light', label: 'Light', icon: Sun },
    { value: 'dark', label: 'Dark', icon: Moon },
    { value: 'system', label: 'System', icon: Monitor },
  ]
  return (
    <Card className="max-w-2xl">
      <CardHeader>
        <div>
          <CardTitle>Appearance</CardTitle>
          <CardDescription>Saved in this browser only.</CardDescription>
        </div>
      </CardHeader>
      <CardContent className="space-y-6">
        <fieldset>
          <legend className="mb-2 text-sm font-medium text-heading">Theme</legend>
          <div className="grid grid-cols-3 gap-2">
            {options.map(({ value, label, icon: Icon }) => (
              <button
                key={value}
                type="button"
                onClick={() => setTheme(value)}
                aria-pressed={theme === value}
                className={cn(
                  'flex flex-col items-center gap-2 rounded-lg border p-4 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring',
                  theme === value ? 'border-primary bg-primary-soft text-primary' : 'border-border hover:bg-surface-muted',
                )}
              >
                <Icon className="size-5" /> {label}
              </button>
            ))}
          </div>
        </fieldset>
        <label className="flex items-center justify-between gap-4">
          <span>
            <span className="block text-sm font-medium text-heading">Compact tables</span>
            <span className="text-xs text-muted-foreground">Show more rows on screen</span>
          </span>
          <Switch checked={compact} onCheckedChange={setCompact} aria-label="Compact tables" />
        </label>
      </CardContent>
    </Card>
  )
}

function SecurityTab() {
  const qc = useQueryClient()
  const navigate = useNavigate()
  const [resetOpen, setResetOpen] = useState(false)
  return (
    <div className="max-w-2xl space-y-4">
      <Card>
        <CardHeader>
          <div className="flex items-center gap-3">
            <ShieldCheck className="size-5 text-primary" />
            <div>
              <CardTitle>Account security</CardTitle>
              <CardDescription>How this dashboard protects your session.</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          <p>You sign in with your mobile number and a one-time code. Access tokens last 15 minutes and are renewed automatically.</p>
          <p>Your session lasts only for this browser tab: closing the tab or signing out ends it.</p>
          <InlineAlert className="mt-3">Signing out of every device at once is not supported by the backend yet. Signing out here ends this browser session.</InlineAlert>
        </CardContent>
        <CardFooter className="justify-end">
          <Button variant="destructive" onClick={async () => { await signOut(qc); navigate('/login', { replace: true }) }}><LogOut /> Sign out</Button>
        </CardFooter>
      </Card>
      {env.useMock && (
        <Card className="border-warning/40">
          <CardHeader>
            <div className="flex items-center gap-3">
              <FlaskConical className="size-5 text-warning" />
              <div>
                <CardTitle>Demo data</CardTitle>
                <CardDescription>Mock mode only. Restores the fictional sample data; your changes are discarded.</CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardFooter className="justify-end">
            <Button variant="outline" onClick={() => setResetOpen(true)}>Reset demo data</Button>
          </CardFooter>
          <ConfirmDialog
            open={resetOpen}
            onOpenChange={setResetOpen}
            title="Reset demo data?"
            description="All mock records go back to the original sample data. You stay signed in."
            confirmLabel="Reset"
            destructive
            onConfirm={async () => {
              // Compile-time guard: production builds drop this branch and the mock chunk.
              if (import.meta.env.MODE !== 'production') {
                const { resetMockDb } = await import('@/mocks/store')
                resetMockDb({ keepSessions: true })
                await qc.invalidateQueries()
                setResetOpen(false)
                toast.success('Demo data restored')
              }
            }}
          />
        </Card>
      )}
    </div>
  )
}

export function ProfilePage() {
  const list = useListParams()
  const tab = ['profile', 'notifications', 'appearance', 'security'].includes(list.filters.tab ?? '') ? list.filters.tab! : 'profile'
  return (
    <>
      <PageHeader title="My profile" description="Your account, notifications and display preferences." />
      <Tabs value={tab} onValueChange={(v) => list.setFilter('tab', v === 'profile' ? undefined : v)}>
        <TabsList className="mb-4">
          <TabsTrigger value="profile">Profile</TabsTrigger>
          <TabsTrigger value="notifications">Notifications</TabsTrigger>
          <TabsTrigger value="appearance">Appearance</TabsTrigger>
          <TabsTrigger value="security">Security</TabsTrigger>
        </TabsList>
        <TabsContent value="profile" className="mt-0"><ProfileTab /></TabsContent>
        <TabsContent value="notifications" className="mt-0"><NotificationsTab /></TabsContent>
        <TabsContent value="appearance" className="mt-0"><AppearanceTab /></TabsContent>
        <TabsContent value="security" className="mt-0"><SecurityTab /></TabsContent>
      </Tabs>
    </>
  )
}
