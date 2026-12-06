import { CheckCheck, CircleCheck } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/feedback/ConfirmDialog'
import { StatusBadge } from '@/components/feedback/StatusBadge'
import { PageHeader } from '@/components/layout/PageHeader'
import { columnHelper, type Columns } from '@/components/tables/columns'
import { DataTable } from '@/components/tables/DataTable'
import { Button } from '@/components/ui/button'
import { LiveIndicator } from '@/features/visitors/components/VisitorBits'
import { useAccess } from '@/hooks/useAccess'
import { errorMessage } from '@/services/apiError'
import { POLL } from '@/services/queryClient'
import { labelOf } from '@/types/labels'
import { formatDateTime, formatTime } from '@/utils/format'
import { Elapsed, NewAlertBanner, SoundToggle } from '../components/SosBits'
import { useAcknowledgeAlert, useActiveAlerts, useResolveAlert } from '../hooks'
import { EMERGENCY_CATEGORY_LABELS, EMERGENCY_STATUS_LABELS } from '../labels'
import type { EmergencyAlert } from '../types'
import { useAlarmSound } from '../useAlarmSound'
import { useAlertArrivals } from '../useAlertArrivals'

const col = columnHelper<EmergencyAlert>()

export function SosMonitorPage() {
  const { can } = useAccess()
  const canManage = can('EMERGENCY_ALERT_MANAGE')
  const alerts = useActiveAlerts()
  const acknowledge = useAcknowledgeAlert()
  const resolve = useResolveAlert()
  const sound = useAlarmSound()
  const { arrived, arrivals, dismiss } = useAlertArrivals(alerts.data?.content)
  const [resolving, setResolving] = useState<EmergencyAlert | null>(null)

  // One alarm per arrival (the audio device is the external system this effect drives).
  const play = sound.play
  useEffect(() => {
    if (arrivals > 0) play()
  }, [arrivals, play])

  const ackMutate = acknowledge.mutate
  // Shared by the table's last column and the phone cards, so the actions exist on every screen size.
  const renderActions = useCallback(
    (a: EmergencyAlert) =>
      canManage ? (
        <div className="flex justify-end gap-2">
          {a.status === 'RAISED' && (
            <Button
              size="sm"
              variant="destructive"
              onClick={() => ackMutate(a.id, { onSuccess: () => toast.success(`Alert from ${a.flat.label} acknowledged`), onError: (e) => toast.error(errorMessage(e)) })}
              aria-label={`Acknowledge alert from ${a.flat.label}`}
            >
              <CheckCheck /> Acknowledge
            </Button>
          )}
          <Button size="sm" variant="outline" onClick={() => setResolving(a)} aria-label={`Resolve alert from ${a.flat.label}`}>
            <CircleCheck /> Resolve
          </Button>
        </div>
      ) : null,
    [ackMutate, canManage],
  )

  const columns = useMemo<Columns<EmergencyAlert>>(() => {
    return [
      col.accessor((a) => a.flat.label, { id: 'flat', header: 'Flat', cell: ({ getValue }) => <span className="font-medium text-heading">{getValue()}</span> }),
      col.accessor((a) => a.raisedBy.name, { id: 'resident', header: 'Resident' }),
      col.display({
        id: 'phone',
        header: 'Phone',
        // Shown in full on this screen: the point is to call back during an emergency.
        cell: ({ row }) => (row.original.raisedBy.mobile ? <a className="font-mono text-primary hover:underline" href={`tel:${row.original.raisedBy.mobile}`}>{row.original.raisedBy.mobile}</a> : '—'),
      }),
      col.accessor('category', { header: 'Alert type', cell: ({ getValue }) => labelOf(EMERGENCY_CATEGORY_LABELS, getValue()) }),
      col.accessor('raisedAt', { header: 'Raised at', cell: ({ getValue }) => <span title={formatDateTime(getValue())}>{formatTime(getValue())}</span> }),
      col.display({ id: 'elapsed', header: 'Elapsed', cell: ({ row }) => <Elapsed since={row.original.raisedAt} /> }),
      col.accessor('status', { header: 'Status', cell: ({ getValue }) => <StatusBadge status={getValue()} labels={EMERGENCY_STATUS_LABELS} /> }),
      col.display({
        id: 'acknowledgedBy',
        header: 'Acknowledged by',
        cell: ({ row }) =>
          row.original.acknowledgedBy ? (
            <span>
              {row.original.acknowledgedBy.name}
              {row.original.acknowledgedAt && <span className="block text-xs text-muted-foreground">{formatTime(row.original.acknowledgedAt)}</span>}
            </span>
          ) : (
            <span className="text-muted-foreground">Not yet</span>
          ),
      }),
      col.display({
        id: 'actions',
        header: () => <span className="sr-only">Actions</span>,
        cell: ({ row }) => renderActions(row.original),
      }),
    ]
  }, [renderActions])

  return (
    <>
      <PageHeader
        title="SOS alerts"
        description="Emergency alerts raised by residents in the app. Open alerts stay here until they are resolved."
        actions={
          <div className="flex flex-wrap items-center gap-4">
            {alerts.data && <LiveIndicator updatedAt={alerts.dataUpdatedAt} intervalSeconds={POLL.sos / 1000} />}
            <SoundToggle enabled={sound.enabled} onChange={sound.setEnabled} supported={sound.supported} unlocked={sound.unlocked} />
          </div>
        }
      />
      <NewAlertBanner alerts={arrived} onDismiss={dismiss} />
      <DataTable
        caption="Active SOS alerts"
        columns={columns}
        data={alerts.data?.content}
        getRowId={(a) => a.id}
        isLoading={alerts.isLoading}
        isFetching={alerts.isFetching}
        error={alerts.error}
        onRetry={() => alerts.refetch()}
        emptyTitle="No active SOS alerts"
        emptyDescription={`New alerts appear here within ${POLL.sos / 1000} seconds, with a banner and an alarm sound.`}
        renderCard={(a) => (
          <div>
            <div className="flex items-start justify-between gap-2">
              <p className="font-medium text-heading">{a.flat.label} · {labelOf(EMERGENCY_CATEGORY_LABELS, a.category)}</p>
              <StatusBadge status={a.status} labels={EMERGENCY_STATUS_LABELS} />
            </div>
            <p className="text-xs text-muted-foreground">
              {a.raisedBy.name} · {a.raisedBy.mobile ? <a className="text-primary underline" href={`tel:${a.raisedBy.mobile}`}>{a.raisedBy.mobile}</a> : '—'} · open <Elapsed since={a.raisedAt} />
            </p>
            <div className="mt-2">{renderActions(a)}</div>
          </div>
        )}
      />
      <ConfirmDialog
        open={!!resolving}
        onOpenChange={(open) => !open && setResolving(null)}
        title={resolving ? `Resolve the alert from ${resolving.flat.label}?` : 'Resolve alert'}
        description="The flat's residents are told the alert is closed. Say what was done."
        confirmLabel="Resolve alert"
        reasonLabel="Resolution note"
        reasonRequired
        loading={resolve.isPending}
        onConfirm={(note) => {
          if (!resolving) return
          const alert = resolving
          setResolving(null)
          resolve.mutate(
            { id: alert.id, body: { note } },
            { onSuccess: () => toast.success(`Alert from ${alert.flat.label} resolved`), onError: (e) => toast.error(errorMessage(e)) },
          )
        }}
      />
    </>
  )
}
