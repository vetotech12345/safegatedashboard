import { Pencil } from 'lucide-react'
import { useState } from 'react'
import { useParams } from 'react-router'
import { DetailList } from '@/components/feedback/DetailList'
import { ErrorState, PageSkeleton } from '@/components/feedback/States'
import { StatusBadge } from '@/components/feedback/StatusBadge'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { useAccess } from '@/hooks/useAccess'
import { formatMoney } from '@/utils/money'
import { AmenityFormDialog } from '../components/AmenityFormDialog'
import { BlackoutDates, SlotsForDate } from '../components/AmenitySchedule'
import { useAmenity } from '../hooks'
import { AMENITY_STATUS_LABELS } from '../labels'
import { describeDays, describeSlotLength, slotTimes } from '../slots'

/** One amenity: its configuration, the slots of a chosen date and its blackout dates. */
export function AmenityDetailPage() {
  const { id } = useParams()
  const { can } = useAccess()
  const canManage = can('AMENITY_MANAGE')
  const amenity = useAmenity(id)
  const [editing, setEditing] = useState(false)

  if (amenity.isLoading) return <PageSkeleton />
  if (amenity.error || !amenity.data) return <ErrorState error={amenity.error} onRetry={() => amenity.refetch()} />
  const a = amenity.data
  const perDay = slotTimes(a.openTime, a.closeTime, a.slotMinutes).length

  return (
    <>
      <PageHeader
        title={a.name}
        description={a.description ?? undefined}
        backTo="/society/amenities"
        backLabel="Amenities"
        meta={<StatusBadge status={a.status} labels={AMENITY_STATUS_LABELS} />}
        actions={canManage && <Button variant="outline" onClick={() => setEditing(true)}><Pencil /> Edit settings</Button>}
      />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-5 lg:col-span-2">
          <h2 className="mb-3 font-semibold text-heading">Booking rules</h2>
          <DetailList
            columns={3}
            items={[
              { label: 'Open', value: `${describeDays(a.openDays)}, ${a.openTime}–${a.closeTime}` },
              { label: 'Slots', value: `${describeSlotLength(a.slotMinutes)} · ${perDay} a day` },
              { label: 'Capacity', value: a.capacity === 1 ? 'One booking per slot (exclusive)' : `${a.capacity} bookings per slot` },
              { label: 'Booking window', value: `Up to ${a.advanceBookingDays} days ahead` },
              { label: 'Charge', value: a.charge ? `${formatMoney(a.charge)} per slot` : 'Free' },
              { label: 'Approval', value: a.requiresApproval ? 'An admin approves every booking' : 'Confirmed at once while the slot has room' },
              { label: 'Bookings', value: `${a.upcomingBookings} upcoming · ${a.totalBookings} in total` },
            ]}
          />
        </Card>
        <SlotsForDate amenity={a} />
        <BlackoutDates amenity={a} canManage={canManage} />
      </div>
      <AmenityFormDialog amenity={a} open={editing} onOpenChange={setEditing} />
    </>
  )
}
