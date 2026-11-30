import { Check, X } from 'lucide-react'
import { useCallback, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/feedback/ConfirmDialog'
import { StatusBadge } from '@/components/feedback/StatusBadge'
import { PageHeader } from '@/components/layout/PageHeader'
import { columnHelper, type Columns } from '@/components/tables/columns'
import { DataTable } from '@/components/tables/DataTable'
import { FilterSelect, TableToolbar } from '@/components/tables/TableToolbar'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useAccess } from '@/hooks/useAccess'
import { useListParams } from '@/hooks/useListParams'
import { errorMessage } from '@/services/apiError'
import { formatDate, maskMobile } from '@/utils/format'
import { formatMoney } from '@/utils/money'
import { useAmenities, useApproveBooking, useBookings, useRejectBooking } from '../hooks'
import { BOOKING_STATUS_LABELS } from '../labels'
import type { AmenityBooking, BookingStatus } from '../types'

const TABS: { id: BookingStatus | 'ALL'; label: string }[] = [
  { id: 'PENDING', label: 'Waiting for approval' },
  { id: 'APPROVED', label: 'Approved' },
  { id: 'REJECTED', label: 'Rejected' },
  { id: 'CANCELLED', label: 'Cancelled' },
  { id: 'ALL', label: 'All' },
]

const col = columnHelper<AmenityBooking>()
const slotFull = (b: AmenityBooking) => b.slot.approved >= b.slot.capacity

/** Booking queue: approve or reject pending bookings. Filters are server-side (contract § Booking endpoints). */
export function BookingsPage() {
  const { can } = useAccess()
  const canDecide = can('AMENITY_BOOKING_MANAGE')
  const list = useListParams()
  const tab = TABS.some((t) => t.id === list.filters.tab) ? (list.filters.tab as BookingStatus | 'ALL') : 'PENDING'
  const { amenityId, from, to } = list.filters
  const bookings = useBookings({ status: tab === 'ALL' ? undefined : tab, amenityId, from, to, page: list.page, size: list.size })
  const amenities = useAmenities({ size: 100 })
  const approve = useApproveBooking()
  const reject = useRejectBooking()
  const [rejecting, setRejecting] = useState<AmenityBooking | null>(null)
  const approveMutate = approve.mutate

  const renderActions = useCallback(
    (b: AmenityBooking) =>
      canDecide && b.status === 'PENDING' ? (
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            size="sm"
            onClick={() => approveMutate(b.id, { onSuccess: () => toast.success(`Booking for ${b.flat.label} approved`), onError: (e) => toast.error(errorMessage(e)) })}
            disabled={slotFull(b)}
            title={slotFull(b) ? 'This slot is already fully booked' : undefined}
            aria-label={`Approve booking for ${b.flat.label} on ${formatDate(b.date)} at ${b.startTime}`}
          >
            <Check /> Approve
          </Button>
          <Button size="sm" variant="outline" onClick={() => setRejecting(b)} aria-label={`Reject booking for ${b.flat.label} on ${formatDate(b.date)} at ${b.startTime}`}>
            <X /> Reject
          </Button>
        </div>
      ) : null,
    [approveMutate, canDecide],
  )

  const columns = useMemo<Columns<AmenityBooking>>(
    () => [
      col.accessor((b) => b.amenity.name, { id: 'amenity', header: 'Amenity', cell: ({ getValue }) => <span className="font-medium text-heading">{getValue()}</span> }),
      col.display({ id: 'when', header: 'Date & time', cell: ({ row }) => <span className="text-sm">{formatDate(row.original.date)}<span className="block font-mono text-xs text-muted-foreground">{row.original.startTime}–{row.original.endTime}</span></span> }),
      col.accessor((b) => b.flat.label, { id: 'flat', header: 'Flat' }),
      col.display({ id: 'by', header: 'Booked by', cell: ({ row }) => <span className="text-sm">{row.original.bookedBy.name}<span className="block text-xs text-muted-foreground">{maskMobile(row.original.bookedBy.mobile)}</span></span> }),
      col.display({ id: 'details', header: 'Guests', cell: ({ row }) => <span className="text-sm">{row.original.guests}{row.original.note && <span className="block max-w-[12rem] truncate text-xs text-muted-foreground">{row.original.note}</span>}</span> }),
      col.accessor('charge', { header: 'Charge', cell: ({ getValue }) => (getValue() ? formatMoney(getValue()) : 'Free') }),
      col.display({
        id: 'slot',
        header: 'Slot',
        cell: ({ row }) => <span className={slotFull(row.original) ? 'text-xs font-medium text-danger' : 'text-xs'}>{row.original.slot.approved} of {row.original.slot.capacity} booked</span>,
      }),
      col.display({
        id: 'status',
        header: 'Status',
        cell: ({ row }) => (
          <span>
            <StatusBadge status={row.original.status} labels={BOOKING_STATUS_LABELS} />
            {row.original.rejectionReason && <span className="mt-1 block max-w-[14rem] text-xs text-muted-foreground">{row.original.rejectionReason}</span>}
          </span>
        ),
      }),
      col.display({ id: 'actions', header: () => <span className="sr-only">Actions</span>, cell: ({ row }) => renderActions(row.original) }),
    ],
    [renderActions],
  )

  return (
    <>
      <PageHeader title="Amenity bookings" description="Approve or reject bookings residents make in the app. A slot never takes more approved bookings than its capacity." backTo="/society/amenities" backLabel="Amenities" />
      <Tabs value={tab} onValueChange={(v) => list.setFilters({ tab: v === 'PENDING' ? undefined : v })}>
        <TabsList className="mb-4">
          {TABS.map((t) => <TabsTrigger key={t.id} value={t.id}>{t.label}</TabsTrigger>)}
        </TabsList>
      </Tabs>
      <TableToolbar showReset={!!(amenityId || from || to)} onReset={() => list.setFilters({ amenityId: undefined, from: undefined, to: undefined })}>
        <FilterSelect label="Amenity" value={amenityId} onChange={(v) => list.setFilter('amenityId', v)} options={(amenities.data?.content ?? []).map((a) => ({ value: a.id, label: a.name }))} />
        <Input type="date" aria-label="Booking date from" className="w-full sm:w-40" value={from ?? ''} max={to} onChange={(e) => list.setFilter('from', e.target.value || undefined)} />
        <Input type="date" aria-label="Booking date to" className="w-full sm:w-40" value={to ?? ''} min={from} onChange={(e) => list.setFilter('to', e.target.value || undefined)} />
      </TableToolbar>
      <DataTable
        caption="Amenity bookings"
        columns={columns}
        data={bookings.data?.content}
        getRowId={(b) => b.id}
        isLoading={bookings.isLoading}
        isFetching={bookings.isFetching}
        error={bookings.error}
        onRetry={() => bookings.refetch()}
        filtered={!!(amenityId || from || to)}
        emptyTitle={tab === 'PENDING' ? 'No bookings waiting for approval' : 'No bookings'}
        pagination={bookings.data && { page: bookings.data.number, size: bookings.data.size, totalElements: bookings.data.totalElements, totalPages: bookings.data.totalPages, onPageChange: list.setPage, onSizeChange: list.setSize }}
        renderCard={(b) => (
          <div>
            <div className="flex items-start justify-between gap-2">
              <p className="font-medium text-heading">{b.amenity.name} · {b.flat.label}</p>
              <StatusBadge status={b.status} labels={BOOKING_STATUS_LABELS} />
            </div>
            <p className="text-xs text-muted-foreground">{formatDate(b.date)} {b.startTime}–{b.endTime} · {b.guests} guests · {b.slot.approved} of {b.slot.capacity} booked</p>
            {b.rejectionReason && <p className="mt-1 text-xs text-muted-foreground">Rejected: {b.rejectionReason}</p>}
            <div className="mt-2">{renderActions(b)}</div>
          </div>
        )}
      />
      <ConfirmDialog
        open={!!rejecting}
        onOpenChange={(o) => !o && setRejecting(null)}
        title={rejecting ? `Reject the ${rejecting.amenity.name} booking for ${rejecting.flat.label}?` : 'Reject booking'}
        description="The flat's residents are told, with your reason."
        confirmLabel="Reject booking"
        destructive
        reasonLabel="Reason (shown to residents)"
        reasonRequired
        loading={reject.isPending}
        onConfirm={(reason) => {
          if (!rejecting) return
          const b = rejecting
          reject.mutate({ id: b.id, body: { reason } }, { onSuccess: () => { setRejecting(null); toast.success('Booking rejected') }, onError: (e) => toast.error(errorMessage(e)) })
        }}
      />
    </>
  )
}
