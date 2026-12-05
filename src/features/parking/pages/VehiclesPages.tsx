import { Ban, Car, Check, Download, KeyRound, Pencil, Power, ShieldCheck, Ticket, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/feedback/ConfirmDialog'
import { DetailList } from '@/components/feedback/DetailList'
import { ErrorState, InlineAlert, PageSkeleton } from '@/components/feedback/States'
import { PageHeader } from '@/components/layout/PageHeader'
import { columnHelper, type Columns } from '@/components/tables/columns'
import { DataTable } from '@/components/tables/DataTable'
import { FilterSelect, SearchInput, TableToolbar } from '@/components/tables/TableToolbar'
import { Badge } from '@/components/ui/badge'
import { ExportButton } from '@/components/tables/ExportButton'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { FlatPicker } from '@/features/flats/components/FlatPicker'
import { useAccess } from '@/hooks/useAccess'
import { useListParams } from '@/hooks/useListParams'
import { errorMessage } from '@/services/apiError'
import { optionsFrom } from '@/types/labels'
import { downloadCsv } from '@/utils/csv'
import { formatDate, formatDateTime } from '@/utils/format'
import { IssuePermitDialog, NewAllocationDialog } from '../components/AllocationDialogs'
import { AllocationStatusBadge, PermitStatusBadge, Plate, RegistrationBadge, SlotText, VehicleTypeLabel } from '../components/ParkingBits'
import { SessionsTable } from '../components/Tables'
import { EditVehicleDialog, RegisterVehicleDialog } from '../components/VehicleDialogs'
import { useAllocations, useApproveVehicle, usePermits, useRejectVehicle, useSessions, useSuspendVehicle, useUpdateVehicle, useVehicle, useVehicles } from '../hooks'
import { ALLOCATION_TYPE_LABELS, PERMIT_TYPE_LABELS, REGISTRATION_STATUS_LABELS, VEHICLE_CATEGORY_LABELS, VEHICLE_TYPE_LABELS } from '../labels'
import type { RegistrationStatus, Vehicle, VehicleCategory } from '../types'

const VIEWS: { id: string; label: string; category?: VehicleCategory }[] = [
  { id: 'all', label: 'All vehicles' },
  { id: 'pending', label: 'Pending approval' },
  { id: 'resident', label: 'Resident', category: 'RESIDENT' },
  { id: 'visitor', label: 'Visitor', category: 'VISITOR' },
  { id: 'paid', label: 'Paid parking', category: 'PAID' },
  { id: 'society', label: 'Society', category: 'SOCIETY' },
  { id: 'staff', label: 'Staff', category: 'STAFF' },
  { id: 'service', label: 'Service', category: 'SERVICE' },
  { id: 'emergency', label: 'Emergency', category: 'EMERGENCY' },
]

const col = columnHelper<Vehicle>()

/** Approve / reject / suspend with the backend's remark rules (reject and suspend need remarks). */
function useVehicleReview() {
  const approve = useApproveVehicle()
  const reject = useRejectVehicle()
  const suspend = useSuspendVehicle()
  const [action, setAction] = useState<{ kind: 'approve' | 'reject' | 'suspend'; vehicle: Vehicle } | null>(null)
  const pending = approve.isPending || reject.isPending || suspend.isPending
  const close = () => setAction(null)
  const done = (message: string) => () => {
    toast.success(message)
    close()
  }
  const fail = (e: unknown) => toast.error(errorMessage(e))
  const dialog = (
    <ConfirmDialog
      open={!!action}
      onOpenChange={(o) => !o && close()}
      title={
        action?.kind === 'approve'
          ? `Approve ${action.vehicle.registrationNumber}?`
          : action?.kind === 'reject'
            ? `Reject ${action?.vehicle.registrationNumber}?`
            : `Suspend ${action?.vehicle.registrationNumber}?`
      }
      description={
        action?.kind === 'approve'
          ? action.vehicle.registration.status === 'SUSPENDED'
            ? 'Its suspended slot and permits are reinstated. The guard still verifies the vehicle at every entry.'
            : 'The resident is notified. Approval alone does not let the vehicle in: it still needs a permit or slot and a guard verification.'
          : action?.kind === 'reject'
            ? 'The resident sees your remarks in the app and can correct and resubmit.'
            : 'Its slot and permits are suspended until you approve it again. The guard will refuse entry.'
      }
      confirmLabel={action?.kind === 'approve' ? 'Approve vehicle' : action?.kind === 'reject' ? 'Reject' : 'Suspend vehicle'}
      destructive={action?.kind !== 'approve'}
      reasonLabel="Remarks"
      reasonRequired={action?.kind !== 'approve'}
      loading={pending}
      onConfirm={(remarks) => {
        if (!action) return
        const { kind, vehicle } = action
        if (kind === 'approve') approve.mutate({ id: vehicle.id, remarks }, { onSuccess: done(`${vehicle.registrationNumber} approved`), onError: fail })
        if (kind === 'reject') reject.mutate({ id: vehicle.id, remarks }, { onSuccess: done(`${vehicle.registrationNumber} rejected`), onError: fail })
        if (kind === 'suspend') suspend.mutate({ id: vehicle.id, remarks }, { onSuccess: done(`${vehicle.registrationNumber} suspended`), onError: fail })
      }}
    />
  )
  return { open: (kind: 'approve' | 'reject' | 'suspend', vehicle: Vehicle) => setAction({ kind, vehicle }), dialog }
}

export function VehiclesPage() {
  const list = useListParams({ sort: 'createdAt,desc' })
  const navigate = useNavigate()
  const { can } = useAccess()
  const canApprove = can('VEHICLE_APPROVE')
  const review = useVehicleReview()
  const [registering, setRegistering] = useState(false)
  const view = VIEWS.find((v) => v.id === list.filters.view) ?? VIEWS[0]
  const pendingView = view.id === 'pending'
  const vehicles = useVehicles({
    q: list.q || undefined,
    category: view.category,
    status: pendingView ? 'PENDING' : (list.filters.status as RegistrationStatus | undefined),
    active: list.filters.active ? list.filters.active === 'true' : undefined,
    flatId: list.filters.flatId,
    page: list.page,
    size: list.size,
    sort: list.sort,
  })
  const pendingCount = useVehicles({ status: 'PENDING', active: true, size: 1 })
  const pending = pendingCount.data?.totalElements ?? 0

  const columns = useMemo<Columns<Vehicle>>(
    () => [
      col.accessor('registrationNumber', {
        header: 'Vehicle',
        meta: { sortField: 'registrationNumber' },
        cell: ({ row }) => (
          <div className="flex flex-col items-start gap-1">
            <Link to={`/society/parking/vehicles/${row.original.id}`} className="hover:opacity-80">
              <Plate number={row.original.registrationNumber} />
            </Link>
            <span className="text-xs text-muted-foreground">{[row.original.make, row.original.model, row.original.color].filter(Boolean).join(' · ') || '—'}</span>
          </div>
        ),
      }),
      col.accessor('vehicleType', { header: 'Type', cell: ({ getValue }) => <VehicleTypeLabel type={getValue()} /> }),
      col.accessor('category', { header: 'Category', meta: { hideOnTablet: true }, cell: ({ getValue }) => VEHICLE_CATEGORY_LABELS[getValue()] }),
      col.display({
        id: 'owner',
        header: 'Flat / owner',
        cell: ({ row }) => (
          <span className="text-sm">
            {row.original.flat && <span className="block font-medium text-heading">{row.original.flat.label}</span>}
            {row.original.ownerName && <span className="block text-xs text-muted-foreground">{row.original.ownerName}</span>}
            {!row.original.flat && !row.original.ownerName && '—'}
          </span>
        ),
      }),
      col.display({ id: 'slot', header: 'Slot', cell: ({ row }) => <SlotText slot={row.original.assignedSlot} /> }),
      col.display({
        id: 'permit',
        header: 'Permit',
        meta: { hideOnTablet: true },
        cell: ({ row }) =>
          row.original.activePermit ? (
            <span className="flex flex-col items-start gap-1">
              <span className="font-mono text-xs">{row.original.activePermit.permitNumber}</span>
              <PermitStatusBadge status={row.original.activePermit.status} />
            </span>
          ) : (
            <span className="text-muted-foreground">None</span>
          ),
      }),
      col.accessor((v) => v.registration.status, {
        id: 'status',
        header: 'Registration',
        meta: { sortField: 'registrationStatus' },
        cell: ({ row }) => (
          <span className="flex flex-col items-start gap-1">
            <RegistrationBadge status={row.original.registration.status} />
            {!row.original.active && <Badge>Inactive</Badge>}
          </span>
        ),
      }),
      col.accessor('createdAt', { header: 'Added', meta: { sortField: 'createdAt', hideOnTablet: true }, cell: ({ getValue }) => formatDate(getValue()) }),
      col.display({
        id: 'actions',
        header: () => <span className="sr-only">Actions</span>,
        meta: { className: 'text-right' },
        cell: ({ row }) =>
          canApprove && row.original.registration.status === 'PENDING' && row.original.active ? (
            <div className="flex justify-end gap-1.5">
              <Button size="sm" variant="outline" onClick={() => review.open('approve', row.original)}>
                <Check className="text-success" /> Approve
              </Button>
              <Button size="sm" variant="outline" onClick={() => review.open('reject', row.original)}>
                <X className="text-danger" /> Reject
              </Button>
            </div>
          ) : (
            <Button variant="ghost" size="sm" asChild>
              <Link to={`/society/parking/vehicles/${row.original.id}`}>View</Link>
            </Button>
          ),
      }),
    ],
    [review, canApprove],
  )

  return (
    <>
      <PageHeader
        title={pendingView ? 'Vehicle approvals' : 'Vehicles'}
        description="Resident, visitor, paid, society, staff, service and emergency vehicles of the society."
        actions={
          can('VEHICLE_CREATE') && (
            <Button onClick={() => setRegistering(true)}>
              <Car /> Register vehicle
            </Button>
          )
        }
      />
      <Tabs value={view.id} onValueChange={(v) => list.setFilters({ view: v === 'all' ? undefined : v, status: undefined })}>
        <TabsList className="mb-4">
          {VIEWS.map((v) => (
            <TabsTrigger key={v.id} value={v.id}>
              {v.label}
              {v.id === 'pending' && pending > 0 && <Badge tone="warning">{pending}</Badge>}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      <TableToolbar
        showReset={list.hasActiveFilters && Object.keys(list.filters).some((k) => k !== 'view')}
        onReset={() => list.setFilters({ q: undefined, status: undefined, active: undefined, flatId: undefined })}
        actions={
          <ExportButton
            variant="outline"
            size="sm"
            disabled={!vehicles.data?.content.length}
            onClick={() =>
              downloadCsv('vehicles', vehicles.data?.content ?? [], [
                { header: 'Vehicle number', value: (v) => v.registrationNumber },
                { header: 'Type', value: (v) => v.vehicleType },
                { header: 'Category', value: (v) => v.category },
                { header: 'Make', value: (v) => v.make },
                { header: 'Model', value: (v) => v.model },
                { header: 'Colour', value: (v) => v.color },
                { header: 'Flat', value: (v) => v.flat?.label },
                { header: 'Owner', value: (v) => v.ownerName },
                { header: 'Slot', value: (v) => v.assignedSlot?.number },
                { header: 'Permit', value: (v) => v.activePermit?.permitNumber },
                { header: 'Registration', value: (v) => v.registration.status },
                { header: 'Active', value: (v) => (v.active ? 'Yes' : 'No') },
                { header: 'Added', value: (v) => v.createdAt },
              ])
            }
          >
            <Download /> Export page
          </ExportButton>
        }
      >
        <SearchInput value={list.q} onChange={list.setQ} placeholder="Search number, make, owner or flat…" />
        {!pendingView && <FilterSelect label="Registration" value={list.filters.status} onChange={(v) => list.setFilter('status', v)} options={optionsFrom(REGISTRATION_STATUS_LABELS)} />}
        <FilterSelect label="Status" value={list.filters.active} onChange={(v) => list.setFilter('active', v)} options={[{ value: 'true', label: 'Active' }, { value: 'false', label: 'Inactive' }]} />
        <div className="w-full sm:w-44">
          <FlatPicker value={list.filters.flatId} onChange={(id) => list.setFilter('flatId', id)} />
        </div>
      </TableToolbar>
      <DataTable
        caption="Vehicles"
        columns={columns}
        data={vehicles.data?.content}
        getRowId={(v) => v.id}
        isLoading={vehicles.isLoading}
        isFetching={vehicles.isFetching}
        error={vehicles.error}
        onRetry={() => vehicles.refetch()}
        sort={list.sort}
        onSortChange={list.setSort}
        filtered={list.hasActiveFilters && Object.keys(list.filters).some((k) => k !== 'view')}
        emptyTitle={pendingView ? 'No vehicles waiting for approval' : 'No vehicles yet'}
        emptyDescription={pendingView ? 'Vehicles residents register in the app appear here for review.' : 'Residents register vehicles in the app; the office can register society vehicles here.'}
        onRowClick={(v) => navigate(`/society/parking/vehicles/${v.id}`)}
        renderCard={(v) => (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <Plate number={v.registrationNumber} />
              <RegistrationBadge status={v.registration.status} />
            </div>
            <p className="text-xs text-muted-foreground">
              {VEHICLE_TYPE_LABELS[v.vehicleType]} · {VEHICLE_CATEGORY_LABELS[v.category]} · {v.flat?.label ?? v.ownerName ?? '—'}
              {v.assignedSlot ? ` · slot ${v.assignedSlot.number}` : ''}
            </p>
            {canApprove && v.registration.status === 'PENDING' && v.active && (
              <div className="flex gap-2 pt-1">
                <Button size="sm" variant="outline" className="flex-1" onClick={() => review.open('approve', v)}>
                  <Check className="text-success" /> Approve
                </Button>
                <Button size="sm" variant="outline" className="flex-1" onClick={() => review.open('reject', v)}>
                  <X className="text-danger" /> Reject
                </Button>
              </div>
            )}
          </div>
        )}
        pagination={vehicles.data && { page: vehicles.data.number, size: vehicles.data.size, totalElements: vehicles.data.totalElements, totalPages: vehicles.data.totalPages, onPageChange: list.setPage, onSizeChange: list.setSize }}
      />
      {review.dialog}
      <RegisterVehicleDialog open={registering} onOpenChange={setRegistering} defaultCategory={view.category ?? 'RESIDENT'} onCreated={(v) => navigate(`/society/parking/vehicles/${v.id}`)} />
    </>
  )
}

export function VehicleDetailPage() {
  const { id = '' } = useParams()
  const { can } = useAccess()
  const vehicle = useVehicle(id)
  const allocations = useAllocations({ vehicleId: id, size: 10 }, { enabled: can('PARKING_ALLOCATION_MANAGE') })
  const permits = usePermits({ q: vehicle.data?.registrationNumber, size: 10 }, { enabled: !!vehicle.data && can('PARKING_ALLOCATION_MANAGE') })
  const [historyPage, setHistoryPage] = useState(0)
  const sessions = useSessions({ vehicleId: id, page: historyPage, size: 10 }, { enabled: can('PARKING_LOG_VIEW') })
  const review = useVehicleReview()
  const update = useUpdateVehicle()
  const [editing, setEditing] = useState(false)
  const [allocating, setAllocating] = useState(false)
  const [issuing, setIssuing] = useState(false)
  const [toggling, setToggling] = useState(false)

  if (vehicle.isLoading) return <PageSkeleton />
  if (vehicle.error || !vehicle.data) return <ErrorState error={vehicle.error} onRetry={() => vehicle.refetch()} />
  const v = vehicle.data
  const status = v.registration.status
  const canApprove = can('VEHICLE_APPROVE')
  const canEdit = can('VEHICLE_EDIT')
  const approved = status === 'APPROVED' && v.active

  return (
    <>
      <PageHeader
        title={v.registrationNumber}
        backTo="/society/parking/vehicles"
        backLabel="Vehicles"
        meta={
          <>
            <RegistrationBadge status={status} />
            {!v.active && <Badge>Inactive</Badge>}
          </>
        }
        description={`${VEHICLE_CATEGORY_LABELS[v.category]} vehicle · ${[v.make, v.model, v.color].filter(Boolean).join(' · ') || VEHICLE_TYPE_LABELS[v.vehicleType]}`}
        actions={
          <>
              {canApprove && v.active && (status === 'PENDING' || status === 'REJECTED' || status === 'SUSPENDED') && (
                <Button variant="success" onClick={() => review.open('approve', v)}>
                  <ShieldCheck /> {status === 'SUSPENDED' ? 'Reinstate' : 'Approve'}
                </Button>
              )}
              {canApprove && v.active && status === 'PENDING' && (
                <Button variant="outline" onClick={() => review.open('reject', v)}>
                  <X /> Reject
                </Button>
              )}
              {approved && can('PARKING_ALLOCATION_MANAGE') && !v.assignedSlot && (
                <Button onClick={() => setAllocating(true)}>
                  <KeyRound /> Allocate slot
                </Button>
              )}
              {approved && can('PARKING_ALLOCATION_MANAGE') && (
                <Button variant="outline" onClick={() => setIssuing(true)}>
                  <Ticket /> Issue permit
                </Button>
              )}
              {canEdit && (
                <Button variant="outline" onClick={() => setEditing(true)}>
                  <Pencil /> Edit
                </Button>
              )}
              {canApprove && approved && (
                <Button variant="outline" onClick={() => review.open('suspend', v)}>
                  <Ban /> Suspend
                </Button>
              )}
              {canEdit && (
                <Button variant="outline" onClick={() => setToggling(true)}>
                  <Power /> {v.active ? 'Deactivate' : 'Reactivate'}
                </Button>
              )}
          </>
        }
      />

      {status === 'PENDING' && <InlineAlert tone="warning" className="mb-4" title="Waiting for the society office">Check the vehicle documents with the resident, then approve or reject. Approval never bypasses the gate: the guard still verifies the vehicle and it needs a permit or slot.</InlineAlert>}
      {status === 'SUSPENDED' && <InlineAlert tone="danger" className="mb-4" title="Suspended">{v.registration.remarks ?? 'Its slot and permits are suspended; the gate refuses entry.'}</InlineAlert>}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Vehicle</CardTitle>
          </CardHeader>
          <CardContent>
            <DetailList
              columns={3}
              items={[
                { label: 'Vehicle number', value: <Plate number={v.registrationNumber} /> },
                { label: 'Type', value: <VehicleTypeLabel type={v.vehicleType} /> },
                { label: 'Category', value: VEHICLE_CATEGORY_LABELS[v.category] },
                { label: 'Make / model', value: [v.make, v.model].filter(Boolean).join(' ') || '—' },
                { label: 'Colour', value: v.color },
                { label: 'Flat', value: v.flat ? <span className="font-medium">{v.flat.label}</span> : null },
                { label: 'Owner / user', value: v.ownerName },
                { label: 'Society', value: v.society.name },
                { label: 'Added', value: formatDateTime(v.createdAt) },
              ]}
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Registration review</CardTitle>
          </CardHeader>
          <CardContent>
            <DetailList
              columns={1}
              items={[
                { label: 'Status', value: <RegistrationBadge status={status} /> },
                { label: 'Submitted', value: formatDateTime(v.registration.submittedAt) },
                { label: 'Reviewed', value: v.registration.reviewedAt ? `${formatDateTime(v.registration.reviewedAt)} · ${v.registration.reviewedBy ?? ''}` : 'Not yet' },
                { label: 'Remarks', value: v.registration.remarks },
              ]}
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <div className="min-w-0">
              <CardTitle>Parking</CardTitle>
              <CardDescription>Assigned slot and permit right now</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <DetailList
              columns={1}
              items={[
                {
                  label: 'Assigned slot',
                  value: v.assignedSlot ? (
                    <Link className="hover:underline" to={`/society/parking/areas/${v.assignedSlot.area.id}`}>
                      <SlotText slot={v.assignedSlot} />
                    </Link>
                  ) : (
                    'No slot allocated'
                  ),
                },
                {
                  label: 'Active permit',
                  value: v.activePermit ? (
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs">{v.activePermit.permitNumber}</span>
                      <PermitStatusBadge status={v.activePermit.status} />
                      <span className="text-xs text-muted-foreground">{PERMIT_TYPE_LABELS[v.activePermit.type]}{v.activePermit.validUntil ? ` · until ${formatDate(v.activePermit.validUntil)}` : ''}</span>
                    </span>
                  ) : (
                    'No permit'
                  ),
                },
              ]}
            />
          </CardContent>
        </Card>
        {can('PARKING_ALLOCATION_MANAGE') && (
          <Card className="lg:col-span-2">
            <CardHeader>
              <div className="min-w-0">
                <CardTitle>Allocations and permits</CardTitle>
                <CardDescription>Slot allocations of this vehicle and permits issued for its number</CardDescription>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {allocations.data?.content.length ? (
                <ul className="divide-y divide-border rounded-lg border border-border">
                  {allocations.data.content.map((a) => (
                    <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
                      <span>
                        <SlotText slot={a.slot} /> · {ALLOCATION_TYPE_LABELS[a.allocationType]}
                        <span className="block text-xs text-muted-foreground">
                          {formatDate(a.validFrom)} – {a.validUntil ? formatDate(a.validUntil) : 'open-ended'}
                          {a.endReason ? ` · ${a.endReason}` : ''}
                        </span>
                      </span>
                      <AllocationStatusBadge status={a.status} />
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">{allocations.isLoading ? 'Loading…' : 'No allocations.'}</p>
              )}
              {permits.data && permits.data.content.length > 0 && (
                <ul className="divide-y divide-border rounded-lg border border-border">
                  {permits.data.content.map((p) => (
                    <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
                      <span>
                        <span className="font-mono text-xs">{p.permitNumber}</span> · {PERMIT_TYPE_LABELS[p.type]}
                        <span className="block text-xs text-muted-foreground">
                          {formatDate(p.validFrom)} – {p.validUntil ? formatDate(p.validUntil) : 'no end'} · issued by {p.issuedBy ?? '—'}
                        </span>
                      </span>
                      <PermitStatusBadge status={p.status} />
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        )}
      </div>

      {can('PARKING_LOG_VIEW') && (
        <section className="mt-6" aria-label="Movement history">
          <h2 className="mb-3 text-base font-semibold text-heading">Movement history</h2>
          <SessionsTable query={sessions} variant="vehicle" onPageChange={setHistoryPage} emptyTitle="No entries recorded" emptyDescription="Entries and exits recorded by the guards appear here." caption="Movement history" />
        </section>
      )}

      {review.dialog}
      <EditVehicleDialog vehicle={v} open={editing} onOpenChange={setEditing} />
      <NewAllocationDialog open={allocating} onOpenChange={setAllocating} defaultVehicle={v} />
      <IssuePermitDialog open={issuing} onOpenChange={setIssuing} defaultVehicle={v} />
      <ConfirmDialog
        open={toggling}
        onOpenChange={setToggling}
        title={v.active ? `Deactivate ${v.registrationNumber}?` : `Reactivate ${v.registrationNumber}?`}
        description={v.active ? 'Its slot allocations and permits end. The server refuses this while the vehicle is inside.' : 'The vehicle becomes active again. It keeps its registration status; allocate a slot or issue a permit as needed.'}
        confirmLabel={v.active ? 'Deactivate' : 'Reactivate'}
        destructive={v.active}
        loading={update.isPending}
        onConfirm={() =>
          update.mutate(
            { id: v.id, body: { active: !v.active } },
            { onSuccess: (u) => { toast.success(u.active ? `${u.registrationNumber} reactivated` : `${u.registrationNumber} deactivated`); setToggling(false) }, onError: (e) => toast.error(errorMessage(e)) },
          )
        }
      />
    </>
  )
}
