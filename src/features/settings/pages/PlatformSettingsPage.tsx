import { Plus, Save } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { ErrorState, ListSkeleton } from '@/components/feedback/States'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { Input, Label } from '@/components/ui/input'
import type { PlatformSetting } from '@/features/societies/types'
import { usePlatformSettings, useUpdatePlatformSettings } from '@/features/societies/hooks'
import { toApiError } from '@/services/apiError'
import { formatDateTime } from '@/utils/format'

const KEY_RE = /^[a-z0-9.-]{3,80}$/

function SettingsEditor({ settings, saving, onSave }: { settings: PlatformSetting[]; saving: boolean; onSave: (values: Record<string, string>) => void }) {
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(settings.map((s) => [s.key, s.value])))
  const changed = Object.fromEntries(Object.entries(values).filter(([k, v]) => settings.find((s) => s.key === k)?.value !== v))
  return (
    <Card>
      <CardHeader><CardTitle>Settings</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        {settings.map((s) => (
          <div key={s.key} className="space-y-1.5">
            <Label htmlFor={`setting-${s.key}`} className="font-mono text-xs">{s.key}</Label>
            <Input id={`setting-${s.key}`} value={values[s.key] ?? ''} maxLength={1000} onChange={(e) => setValues((v) => ({ ...v, [s.key]: e.target.value }))} />
            <p className="text-xs text-muted-foreground">{s.description ?? 'No description'} · updated {formatDateTime(s.updatedAt)}</p>
          </div>
        ))}
      </CardContent>
      <CardFooter className="justify-end">
        <Button disabled={!Object.keys(changed).length} loading={saving} onClick={() => onSave(changed)}><Save /> Save changes</Button>
      </CardFooter>
    </Card>
  )
}

/** GET/PUT /platform/settings — free-form key/value settings (super admin). */
export function PlatformSettingsPage() {
  const settings = usePlatformSettings()
  const update = useUpdatePlatformSettings()
  const [newKey, setNewKey] = useState('')
  const [newValue, setNewValue] = useState('')
  const [keyError, setKeyError] = useState<string | null>(null)

  const save = (payload: Record<string, string>, after?: () => void) =>
    update.mutate(payload, {
      onSuccess: () => { toast.success('Platform settings saved'); after?.() },
      onError: (e) => {
        const err = toApiError(e)
        toast.error(Object.values(err.fieldErrors)[0] ?? err.message)
      },
    })

  return (
    <>
      <PageHeader title="Platform settings" description="Configuration shared by all societies. Changes are recorded in the platform audit log." />
      <div className="max-w-3xl space-y-4">
        {settings.isLoading ? (
          <Card><ListSkeleton rows={3} /></Card>
        ) : settings.error || !settings.data ? (
          <Card><ErrorState error={settings.error} onRetry={() => settings.refetch()} /></Card>
        ) : (
          <SettingsEditor key={settings.dataUpdatedAt} settings={settings.data} saving={update.isPending} onSave={save} />
        )}
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Add a setting</CardTitle>
              <CardDescription>Keys use lowercase letters, digits, dots and hyphens (3–80). Values up to 1000 characters.</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="new-key">Key</Label>
              <Input id="new-key" value={newKey} aria-invalid={!!keyError} onChange={(e) => { setNewKey(e.target.value); setKeyError(null) }} placeholder="feature.example-flag" className="font-mono" />
              {keyError && <p className="text-xs font-medium text-danger">{keyError}</p>}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="new-value">Value</Label>
              <Input id="new-value" value={newValue} maxLength={1000} onChange={(e) => setNewValue(e.target.value)} />
            </div>
          </CardContent>
          <CardFooter className="justify-end">
            <Button
              variant="outline"
              disabled={!newKey}
              loading={update.isPending}
              onClick={() => {
                if (!KEY_RE.test(newKey)) return setKeyError('Use 3–80 lowercase letters, digits, dots or hyphens')
                if (settings.data?.some((s) => s.key === newKey)) return setKeyError('This key already exists')
                save({ [newKey]: newValue }, () => { setNewKey(''); setNewValue('') })
              }}
            >
              <Plus /> Add setting
            </Button>
          </CardFooter>
        </Card>
      </div>
    </>
  )
}
