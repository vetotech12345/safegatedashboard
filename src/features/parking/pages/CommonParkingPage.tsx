import { KeyRound, Plus, Ticket } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { Meter } from '@/components/charts/BarList'
import { ChartCard } from '@/components/charts/ChartCard'
import { EmptyState } from '@/components/feedback/States'
import { PageHeader } from '@/components/layout/PageHeader'
import { columnHelper, type Columns } from '@/components/tables/columns'
import { DataTable } from '@/components/tables/DataTable'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useAccess } from '@/hooks/useAccess'
import { useListParams } from '@/hooks/useListParams'
import { IssuePermitDialog, NewAllocationDialog } from '../components/AllocationDialogs'
import { SlotActionsLayer } from '../components/InventoryDialogs'
import { PermitStatusBadge, Plate, RegistrationBadge, SlotText, VehicleTypeLabel } from '../components/ParkingBits'
import { SlotGrid, SlotLegend } from '../components/SlotGrid'
import { SessionsTable } from '../components/Tables'
import { RegisterVehicleDialog } from '../components/VehicleDialogs'
import { useAllSlots, useOccupancy, useParkingAreas, useSessions, useVehicles } from '../hooks'
import { PARKING_USAGE_LABELS, VEHICLE_CATEGORY_LABELS } from '../labels'
import type { ParkingUsage, Vehicle, VehicleCategory } from '../types'

const CATEGORIES: { id: VehicleCategory; label: string }[] = [
  { id: 'SOCIETY', label: 'Society vehicles' },
  { id: 'STAFF', label: 'Staff vehicles' },
  { id: 'SERVICE', label: 'Service vehicles' },
  { id: 'EMERGENCY', label: 'Emergency vehicles' },
]
const SOCIETY_USAGES: ParkingUsage[] = ['SOCIETY', 'STAFF', 'SERVICE', 'EMERGENCY', 'RESERVED', 'COMMON']

const col = columnHelper<Vehicle>()

/** Society-owned, staff, service and emergency vehicles, and the reserved / common slots they use. */
export function CommonParkingPage() {
  const list = useListParams()
  const navigate = useNavigate()
  const { can } = useAccess()
  const category = CATEGORIES.find((c) => c.id === list.filters.category)?.id ?? 'SOCIETY'
  const vehicles = useVehicles({ category, active: true, page: list.page, size: list.size, sort: 'registrationNumber,asc' })
  const sessions = useSessions({ category, size: 10 }, { live: true })
  const occupancy = useOccupancy()
  const areas = useParkingAreas(true)
  const slots = useAllSlots()
  const [registering, setRegistering] = useState(false)
  const [allocating, setAllocating] = useState<Vehicle | null>(null)
  const [issuing, setIssuing] = useState<Vehicle | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const reservedSlots = useMemo(() => (slots.data?.slots ?? []).filter((s) => SOCIETY_USAGES.includes(s.usage)), [slots.data])
  const usageRows = (occupancy.data?.usages ?? []).filter((u) => SOCIETY_USAGES.includes(u.usage))
  const selected = reservedSlots.find((s) => s.id === selectedId) ?? null
  const canAllocate = can('PARKING_ALLOCATION_MANAGE')

  const columns = useMemo<Columns<Vehicle>>(
    () => [
      col.accessor('registrationNumber', {
        header: 'Vehicle',
        cell: ({ row }) => (
          <Link to={`/society/parking/vehicles/${row.original.id}`} className="flex flex-col items-start gap-1 hover:opacity-80">
            <Plate number={row.original.registrationNumber} />
            <span className="text-xs text-muted-foreground">{[row.original.make, row.original.model].filter(Boolean).join(' ') || '—'}</span>
          </Link>
        ),
      }),
      col.accessor('ownerName', { header: 'Used by', cell: ({ getValue }) => getValue() ?? '—' }),
      col.accessor('vehicleType', { header: 'Type', cell: ({ getValue }) => <VehicleTypeLabel type={getValue()} /> }),
      col.display({ id: 'slot', header: 'Reserved slot', cell: ({ row }) => <SlotText slot={row.original.assignedSlot} /> }),
      col.display({ id: 'permit', header: 'Permit', cell: ({ row }) => (row.original.activePermit ? <span className="flex flex-col items-start gap-1"><span className="font-mono text-xs">{row.original.activePermit.permitNumber}</span><PermitStatusBadge status={row.original.activePermit.status} /></span> : <span className="text-muted-foreground">None</span>) }),
      col.accessor((v) => v.registration.status, { id: 'status', header: 'Registration', cell: ({ getValue }) => <RegistrationBadge status={getValue()} /> }),
      col.display({
        id: 'actions',
        header: () => <span className="sr-only">Actions</span>,
        meta: { className: 'text-right' },
        cell: ({ row }) =>
          canAllocate && row.original.registration.status === 'APPROVED' ? (
            <div className="flex justify-end gap-1.5">
              {!row.original.assignedSlot && <Button size="sm" variant="outline" onClick={() => setAllocating(row.original)}><KeyRound /> Assign slot</Button>}
              {!row.original.activePermit && <Button size="sm" variant="outline" onClick={() => setIssuing(row.original)}><Ticket /> Permit</Button>}
            </div>
          ) : null,
      }),
    ],
    [canAllocate],
  )

  return (
    <>
      <PageHeader
        title="Society & common parking"
        description="Society-owned, maintenance, staff, service and emergency vehicles, kept apart from resident vehicles, and the reserved and common slots they use."
        actions={can('VEHICLE_CREATE') && <Button onClick={() => setRegistering(true)}><Plus /> Register society vehicle</Button>}
      />
      <Tabs value={category} onValueChange={(v) => list.setFilter('category', v === 'SOCIETY' ? undefined : v)}>
        <TabsList className="mb-4">
          {CATEGORIES.map((c) => <TabsTrigger key={c.id} value={c.id}>{c.label}</TabsTrigger>)}
        </TabsList>
      </Tabs>
      <DataTable
        caption={CATEGORIES.find((c) => c.id === category)?.label}
        columns={columns}
        data={vehicles.data?.content}
        getRowId={(v) => v.id}
        isLoading={vehicles.isLoading}
        isFetching={vehicles.isFetching}
        error={vehicles.error}
        onRetry={() => vehicles.refetch()}
        emptyTitle={`No ${VEHICLE_CATEGORY_LABELS[category].toLowerCase()} vehicles`}
        emptyDescription="Register the society's own vehicles here, then assign them a reserved slot or a permit."
        onRowClick={(v) => navigate(`/society/parking/vehicles/${v.id}`)}
        renderCard={(v) => (
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2"><Plate number={v.registrationNumber} /><RegistrationBadge status={v.registration.status} /></div>
            <p className="text-xs text-muted-foreground">{v.ownerName ?? '—'}{v.assignedSlot ? ` · slot ${v.assignedSlot.number}` : ' · no slot'}</p>
          </div>
        )}
        pagination={vehicles.data && { page: vehicles.data.number, size: vehicles.data.size, totalElements: vehicles.data.totalElements, totalPages: vehicles.data.totalPages, onPageChange: list.setPage, onSizeChange: list.setSize }}
      />

      <section className="mt-6 grid gap-4 xl:grid-cols-3">
        <ChartCard
          title="Reserved & common slot use"
          description="Live, by slot usage"
          isLoading={occupancy.isLoading}
          error={occupancy.error}
          onRetry={() => occupancy.refetch()}
          table={{ columns: ['Usage', 'Occupied', 'Allocated', 'Available', 'In service'], rows: usageRows.map((u) => [PARKING_USAGE_LABELS[u.usage], u.slots.occupied, u.slots.allocated, u.slots.available, u.slots.inService]) }}
          height={200}
        >
          {usageRows.length ? (
            <div className="space-y-4">
              {usageRows.map((u) => (
                <Meter key={u.usage} label={PARKING_USAGE_LABELS[u.usage]} value={u.slots.occupied} total={u.slots.inService} hint={`${u.slots.allocated} allocated · ${u.slots.available} available`} />
              ))}
            </div>
          ) : (
            <p className="py-10 text-center text-sm text-muted-foreground">No society, staff, service, emergency, reserved or common slots yet.</p>
          )}
        </ChartCard>
        <Card className="xl:col-span-2">
          <CardHeader>
            <div className="min-w-0">
              <CardTitle>Reserved and common slots</CardTitle>
              <CardDescription>Society, staff, service, emergency, society-reserved and common bays. Select a slot to assign or reserve it.</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <SlotLegend slots={reservedSlots} />
            {slots.isLoading ? <Skeleton className="h-40 w-full rounded-lg" /> : reservedSlots.length ? <SlotGrid slots={reservedSlots} onSelect={(s) => setSelectedId(s.id)} selectedId={selectedId} /> : <EmptyState title="No reserved or common slots" description="Give slots the usage Society, Staff, Service, Emergency, Society reserved or Common under Areas & slots." />}
          </CardContent>
        </Card>
      </section>

      <section className="mt-6" aria-label="Access history">
        <h2 className="mb-3 text-base font-semibold text-heading">Access history · {CATEGORIES.find((c) => c.id === category)?.label.toLowerCase()}</h2>
        <SessionsTable query={sessions} onPageChange={() => undefined} emptyTitle="No entries recorded" caption="Access history" />
        <Button variant="link" className="mt-2" asChild>
          <Link to={`/society/parking/sessions?category=${category}`}>All entries of this category</Link>
        </Button>
      </section>

      <RegisterVehicleDialog open={registering} onOpenChange={setRegistering} defaultCategory={category} categories={['SOCIETY', 'STAFF', 'SERVICE', 'EMERGENCY']} />
      <NewAllocationDialog open={!!allocating} onOpenChange={(o) => !o && setAllocating(null)} defaultVehicle={allocating ?? undefined} defaultType="SOCIETY" />
      <IssuePermitDialog open={!!issuing} onOpenChange={(o) => !o && setIssuing(null)} defaultVehicle={issuing ?? undefined} />
      <SlotActionsLayer slot={selected} onClose={() => setSelectedId(null)} areas={areas.data ?? []} />
    </>
  )
}
