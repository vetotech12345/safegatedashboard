import { Siren, Volume2, VolumeX, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { useNow } from '@/hooks/useNow'
import { labelOf } from '@/types/labels'
import { EMERGENCY_CATEGORY_LABELS } from '../labels'
import { formatElapsed } from '../time'
import type { EmergencyAlert } from '../types'

/** Live timer cell. Each cell ticks on its own so the table does not re-render every second. */
export function Elapsed({ since }: { since: string }) {
  const now = useNow(1000)
  const minutes = (now - Date.parse(since)) / 60_000
  return (
    <span className={minutes >= 5 ? 'font-mono font-semibold text-danger' : 'font-mono'} aria-label={`Open for ${formatElapsed(since, now)}`}>
      {formatElapsed(since, now)}
    </span>
  )
}

/**
 * Red banner for alerts that arrived while the monitor was open. The pulse uses `motion-safe:` so it is off for
 * users who ask for reduced motion (the global reduced-motion rule in styles/index.css also stops animations).
 */
export function NewAlertBanner({ alerts, onDismiss }: { alerts: EmergencyAlert[]; onDismiss: () => void }) {
  if (!alerts.length) return null
  const [latest] = alerts
  return (
    <div role="alert" className="mb-4 flex items-start gap-3 rounded-xl border border-danger bg-danger-soft p-4 text-danger">
      <Siren className="mt-0.5 size-5 shrink-0 motion-safe:animate-pulse" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{alerts.length === 1 ? 'New SOS alert' : `${alerts.length} new SOS alerts`}</p>
        <p className="text-sm text-heading">
          {labelOf(EMERGENCY_CATEGORY_LABELS, latest.category)} · {latest.flat.label} · raised by {latest.raisedBy.name}
          {latest.raisedBy.mobile && (
            <>
              {' · '}
              <a className="font-medium underline" href={`tel:${latest.raisedBy.mobile}`}>{latest.raisedBy.mobile}</a>
            </>
          )}
        </p>
      </div>
      <Button variant="ghost" size="sm" onClick={onDismiss} aria-label="Dismiss new alert banner">
        <X />
      </Button>
    </div>
  )
}

export function SoundToggle({ enabled, onChange, supported, unlocked }: { enabled: boolean; onChange: (on: boolean) => void; supported: boolean; unlocked: boolean }) {
  if (!supported) return <span className="text-xs text-muted-foreground">Alarm sound not supported in this browser</span>
  return (
    <div className="flex flex-col items-end gap-0.5">
      <label className="inline-flex items-center gap-2 text-sm">
        {enabled ? <Volume2 className="size-4" aria-hidden /> : <VolumeX className="size-4" aria-hidden />}
        Alarm sound
        <Switch checked={enabled} onCheckedChange={onChange} aria-label="Alarm sound" />
      </label>
      {enabled && !unlocked && <span className="text-xs text-muted-foreground">Click anywhere on the page to allow the sound.</span>}
    </div>
  )
}
