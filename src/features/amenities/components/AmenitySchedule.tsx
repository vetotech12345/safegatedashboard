import { zodResolver } from '@hookform/resolvers/zod'
import { CalendarOff, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { ErrorState, InlineAlert, ListSkeleton } from '@/components/feedback/States'
import { FormField } from '@/components/forms/FormField'
import { applyServerErrors } from '@/components/forms/serverErrors'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { useToday } from '@/hooks/useToday'
import { errorMessage } from '@/services/apiError'
import { formatDate } from '@/utils/format'
import { useAddBlackout, useAmenitySlots, useRemoveBlackout } from '../hooks'
import { blackoutSchema, type BlackoutForm } from '../schemas'
import type { Amenity } from '../types'

/** The slots of one date, with their occupancy (GET /amenities/{id}/slots). */
export function SlotsForDate({ amenity }: { amenity: Amenity }) {
  const today = useToday()
  const [date, setDate] = useState(today)
  const slots = useAmenitySlots(amenity.id, date)
  const blackout = amenity.blackoutDates.find((b) => b.date === date)
  return (
    <Card className="p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold text-heading">Slots</h2>
        <Input type="date" aria-label="Slots on" className="w-44" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
      </div>
      {slots.isLoading ? (
        <ListSkeleton rows={3} />
      ) : slots.error ? (
        <ErrorState error={slots.error} onRetry={() => slots.refetch()} compact />
      ) : !slots.data?.length ? (
        <p className="text-sm text-muted-foreground">{blackout ? `Closed: ${blackout.reason}` : 'Closed on this day.'}</p>
      ) : (
        <ul className="grid gap-2 sm:grid-cols-2" aria-label={`Slots on ${formatDate(date)}`}>
          {slots.data.map((s) => (
            <li key={s.startTime} className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-sm">
              <span className="font-mono">{s.startTime}–{s.endTime}</span>
              <span className="flex items-center gap-2 text-xs text-muted-foreground">
                {s.approved}/{s.capacity} booked{s.pending ? ` · ${s.pending} pending` : ''}
                <Badge tone={s.available ? 'success' : 'danger'}>{s.available ? 'Available' : 'Full'}</Badge>
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

/** Whole days the amenity is closed. Adding one is refused while approved bookings exist that day. */
export function BlackoutDates({ amenity, canManage }: { amenity: Amenity; canManage: boolean }) {
  const today = useToday()
  const add = useAddBlackout()
  const remove = useRemoveBlackout()
  const [refusal, setRefusal] = useState<string | null>(null)
  const form = useForm<BlackoutForm>({ resolver: zodResolver(blackoutSchema), defaultValues: { date: '', reason: '' } })
  const errors = form.formState.errors
  const submit = form.handleSubmit((v) => {
    setRefusal(null)
    add.mutate(
      { id: amenity.id, body: { date: v.date, reason: v.reason.trim() } },
      {
        onSuccess: () => { toast.success(`${amenity.name} closed on ${formatDate(v.date)}`); form.reset({ date: '', reason: '' }) },
        // Field errors go under the fields; conflicts (existing bookings, duplicate) are shown above the form.
        onError: (e) => { if (!applyServerErrors(e, form.setError, ['date', 'reason'])) setRefusal(errorMessage(e)) },
      },
    )
  })
  const dates = [...amenity.blackoutDates].sort((a, b) => a.date.localeCompare(b.date))
  return (
    <Card className="p-5">
      <h2 className="mb-3 font-semibold text-heading">Blackout dates</h2>
      {dates.length ? (
        <ul className="mb-4 divide-y divide-border rounded-lg border border-border" aria-label="Blackout dates">
          {dates.map((b) => (
            <li key={b.date} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
              <span className="flex items-center gap-2"><CalendarOff className="size-4 text-muted-foreground" aria-hidden />{formatDate(b.date)} · {b.reason}</span>
              {canManage && (
                <Button size="sm" variant="ghost" aria-label={`Remove blackout on ${formatDate(b.date)}`} loading={remove.isPending && remove.variables?.date === b.date}
                  onClick={() => remove.mutate({ id: amenity.id, date: b.date }, { onSuccess: () => toast.success('Blackout removed'), onError: (e) => toast.error(errorMessage(e)) })}>
                  <Trash2 />
                </Button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mb-4 text-sm text-muted-foreground">No blackout dates.</p>
      )}
      {canManage && (
        <form onSubmit={submit} noValidate className="space-y-3">
          {refusal && <InlineAlert tone="danger">{refusal}</InlineAlert>}
          <div className="grid gap-3 sm:grid-cols-[11rem_1fr_auto] sm:items-end">
            <FormField label="Date" error={errors.date?.message} required>
              <Input type="date" min={today} {...form.register('date')} />
            </FormField>
            <FormField label="Reason" error={errors.reason?.message} required>
              <Input {...form.register('reason')} placeholder="Pool maintenance" />
            </FormField>
            <Button type="submit" loading={add.isPending}>Close this day</Button>
          </div>
        </form>
      )}
    </Card>
  )
}
