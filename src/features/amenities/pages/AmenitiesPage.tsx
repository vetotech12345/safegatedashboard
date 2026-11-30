import { CalendarCheck, Pencil, Plus, Power, Trash2 } from 'lucide-react'
import { useCallback, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/feedback/ConfirmDialog'
import { StatusBadge } from '@/components/feedback/StatusBadge'
import { PageHeader } from '@/components/layout/PageHeader'
import { columnHelper, type Columns } from '@/components/tables/columns'
import { DataTable } from '@/components/tables/DataTable'
import { FilterSelect, TableToolbar } from '@/components/tables/TableToolbar'
import { Button } from '@/components/ui/button'
import { useAccess } from '@/hooks/useAccess'
import { useListParams } from '@/hooks/useListParams'
import { errorMessage } from '@/services/apiError'
import type { ActiveStatus } from '@/types/api'
import { optionsFrom } from '@/types/labels'
import { formatMoney } from '@/utils/money'
import { AmenityFormDialog } from '../components/AmenityFormDialog'
import { useAmenities, useDeleteAmenity, useSetAmenityStatus } from '../hooks'
import { AMENITY_STATUS_LABELS } from '../labels'
import { describeDays, describeSlotLength } from '../slots'
import type { Amenity } from '../types'

const col = columnHelper<Amenity>()

export function AmenitiesPage() {
  const { can } = useAccess()
  const canManage = can('AMENITY_MANAGE')
  const navigate = useNavigate()
  const list = useListParams()
  const raw = list.filters.status
  const status: ActiveStatus | undefined = raw === 'ACTIVE' || raw === 'INACTIVE' ? raw : undefined
  const amenities = useAmenities({ status, page: list.page, size: list.size })
  const setStatus = useSetAmenityStatus()
  const remove = useDeleteAmenity()
  const [editing, setEditing] = useState<Amenity | null>(null)
  const [creating, setCreating] = useState(false)
  const [toggling, setToggling] = useState<Amenity | null>(null)
  const [deleting, setDeleting] = useState<Amenity | null>(null)

  const renderActions = useCallback(
    (a: Amenity) =>
      canManage ? (
        <div className="flex flex-wrap justify-end gap-2">
          <Button size="sm" variant="outline" onClick={() => setEditing(a)} aria-label={`Edit ${a.name}`}>
            <Pencil /> Edit
          </Button>
          <Button size="sm" variant="outline" onClick={() => setToggling(a)} aria-label={`${a.status === 'ACTIVE' ? 'Deactivate' : 'Activate'} ${a.name}`}>
            <Power /> {a.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}
          </Button>
          {/* Only an amenity that was never booked can be deleted; the others are deactivated. */}
          {a.totalBookings === 0 && (
            <Button size="sm" variant="outline" onClick={() => setDeleting(a)} aria-label={`Delete ${a.name}`}>
              <Trash2 /> Delete
            </Button>
          )}
        </div>
      ) : null,
    [canManage],
  )

  const columns = useMemo<Columns<Amenity>>(
    () => [
      col.accessor('name', {
        header: 'Amenity',
        cell: ({ row }) => (
          <div className="min-w-0 max-w-xs">
            <Link to={`/society/amenities/${row.original.id}`} className="font-medium text-heading hover:underline">{row.original.name}</Link>
            {row.original.description && <span className="line-clamp-1 text-xs text-muted-foreground">{row.original.description}</span>}
          </div>
        ),
      }),
      col.display({
        id: 'hours',
        header: 'Hours & slots',
        cell: ({ row }) => (
          <span className="text-xs">
            {describeDays(row.original.openDays)} · {row.original.openTime}–{row.original.closeTime}
            <span className="block text-muted-foreground">{describeSlotLength(row.original.slotMinutes)} slots · book {row.original.advanceBookingDays} days ahead</span>
          </span>
        ),
      }),
      col.accessor('capacity', { header: 'Capacity', cell: ({ getValue }) => (getValue() === 1 ? 'Exclusive' : `${getValue()} per slot`) }),
      col.accessor('charge', { header: 'Charge', cell: ({ getValue }) => (getValue() ? `${formatMoney(getValue())} / slot` : 'Free') }),
      col.accessor('requiresApproval', { header: 'Approval', cell: ({ getValue }) => (getValue() ? 'Needs approval' : 'Instant') }),
      col.display({ id: 'bookings', header: 'Bookings', cell: ({ row }) => <span className="text-xs">{row.original.upcomingBookings} upcoming<span className="block text-muted-foreground">{row.original.totalBookings} in total</span></span> }),
      col.accessor('status', { header: 'Status', cell: ({ getValue }) => <StatusBadge status={getValue()} labels={AMENITY_STATUS_LABELS} /> }),
      col.display({ id: 'actions', header: () => <span className="sr-only">Actions</span>, cell: ({ row }) => <div onClick={(e) => e.stopPropagation()}>{renderActions(row.original)}</div> }),
    ],
    [renderActions],
  )

  const deactivating = toggling?.status === 'ACTIVE'
  return (
    <>
      <PageHeader
        title="Amenities"
        description="Bookable places and their time slots. Residents book in the app; you approve bookings in the queue."
        actions={
          <>
            <Button variant="outline" asChild><Link to="/society/amenities/bookings"><CalendarCheck /> Booking queue</Link></Button>
            {canManage && <Button onClick={() => setCreating(true)}><Plus /> New amenity</Button>}
          </>
        }
      />
      <TableToolbar showReset={!!status} onReset={() => list.setFilter('status', undefined)}>
        <FilterSelect label="Status" value={status} onChange={(v) => list.setFilter('status', v)} options={optionsFrom(AMENITY_STATUS_LABELS)} />
      </TableToolbar>
      <DataTable
        caption="Amenities"
        columns={columns}
        data={amenities.data?.content}
        getRowId={(a) => a.id}
        isLoading={amenities.isLoading}
        isFetching={amenities.isFetching}
        error={amenities.error}
        onRetry={() => amenities.refetch()}
        filtered={!!status}
        emptyTitle="No amenities yet"
        emptyDescription="Add the clubhouse, gym or courts residents can book."
        emptyAction={canManage ? <Button onClick={() => setCreating(true)}><Plus /> New amenity</Button> : undefined}
        onRowClick={(a) => navigate(`/society/amenities/${a.id}`)}
        pagination={amenities.data && { page: amenities.data.number, size: amenities.data.size, totalElements: amenities.data.totalElements, totalPages: amenities.data.totalPages, onPageChange: list.setPage, onSizeChange: list.setSize }}
        renderCard={(a) => (
          <div>
            <div className="flex items-start justify-between gap-2">
              <p className="font-medium text-heading">{a.name}</p>
              <StatusBadge status={a.status} labels={AMENITY_STATUS_LABELS} />
            </div>
            <p className="text-xs text-muted-foreground">{describeDays(a.openDays)} · {a.openTime}–{a.closeTime} · {a.charge ? formatMoney(a.charge) : 'Free'} · {a.upcomingBookings} upcoming</p>
            <div className="mt-2">{renderActions(a)}</div>
          </div>
        )}
      />
      <AmenityFormDialog amenity={editing} open={creating || !!editing} onOpenChange={(o) => { if (!o) { setCreating(false); setEditing(null) } }} />
      <ConfirmDialog
        open={!!toggling}
        onOpenChange={(o) => !o && setToggling(null)}
        title={deactivating ? `Deactivate ${toggling?.name}?` : `Activate ${toggling?.name}?`}
        description={
          deactivating
            ? `Residents can no longer book it. ${toggling?.upcomingBookings ? `Its ${toggling.upcomingBookings} upcoming bookings stay as they are: reject them in the queue if the amenity cannot be used.` : 'It has no upcoming bookings.'} Its booking history is kept.`
            : 'Residents can book it again.'
        }
        confirmLabel={deactivating ? 'Deactivate' : 'Activate'}
        destructive={deactivating}
        loading={setStatus.isPending}
        onConfirm={() => {
          if (!toggling) return
          const a = toggling
          setStatus.mutate(
            { id: a.id, body: { status: deactivating ? 'INACTIVE' : 'ACTIVE' } },
            { onSuccess: () => { setToggling(null); toast.success(`${a.name} ${deactivating ? 'deactivated' : 'activated'}`) }, onError: (e) => toast.error(errorMessage(e)) },
          )
        }}
      />
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete ${deleting?.name}?`}
        description="It has never been booked, so it can be removed completely. This cannot be undone."
        confirmLabel="Delete"
        destructive
        loading={remove.isPending}
        onConfirm={() => {
          if (!deleting) return
          const a = deleting
          remove.mutate(a.id, { onSuccess: () => { setDeleting(null); toast.success(`${a.name} deleted`) }, onError: (e) => toast.error(errorMessage(e)) })
        }}
      />
    </>
  )
}
