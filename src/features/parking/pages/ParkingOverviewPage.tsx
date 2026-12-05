import {
  ArrowLeftRight,
  Ban,
  Car,
  CircleParking,
  Clock,
  HandCoins,
  IndianRupee,
  Inbox,
  KeyRound,
  LayoutGrid,
  Plus,
  ShieldAlert,
  SquareParking,
  UserRoundCheck,
} from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { Meter } from '@/components/charts/BarList'
import { ChartCard } from '@/components/charts/ChartCard'
import { StatCard } from '@/components/feedback/StatCard'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/button'
import { WidgetCard, WidgetRow } from '@/features/dashboard/components/Widgets'
import { useAccess } from '@/hooks/useAccess'
import { formatDuration, formatRelative, formatTime } from '@/utils/format'
import { NewAllocationDialog } from '../components/AllocationDialogs'
import { LiveUpdated, MoneyStatCard, Plate, SessionStatusBadge } from '../components/ParkingBits'
import { RegisterVehicleDialog } from '../components/VehicleDialogs'
import { useGateDashboard, useOccupancy, useParkingOverview, useParkingRequests, useSessions, useVehicles } from '../hooks'
import { PARKING_USAGE_LABELS, REQUEST_TYPE_LABELS, VEHICLE_CATEGORY_LABELS } from '../labels'
import { formatMoney } from '../money'

export function ParkingOverviewPage() {
  const { can, societyName } = useAccess()
  const overview = useParkingOverview()
  const occupancy = useOccupancy()
  const gate = useGateDashboard()
  const pendingVehicles = useVehicles({ status: 'PENDING', active: true, size: 5, sort: 'createdAt,asc' }, { enabled: can('VEHICLE_VIEW') && can('VEHICLE_APPROVE') })
  const pendingRequests = useParkingRequests({ status: 'PENDING', size: 5 }, { enabled: can('PARKING_ALLOCATION_MANAGE') })
  const overstays = useSessions({ scope: 'OVERSTAY', size: 5 }, { live: true })
  const [registering, setRegistering] = useState(false)
  const [allocating, setAllocating] = useState(false)
  const o = overview.data
  const slots = o?.slots

  return (
    <>
      <PageHeader
        title="Parking overview"
        description={
          <>
            {societyName ? `${societyName} · ` : ''}Live slot, vehicle and payment figures from the server.{' '}
            <LiveUpdated updatedAt={overview.dataUpdatedAt} intervalSeconds={30} fetching={overview.isFetching} />
          </>
        }
        actions={
          <>
            {can('VEHICLE_CREATE') && (
              <Button variant="outline" onClick={() => setRegistering(true)}>
                <Car /> Register vehicle
              </Button>
            )}
            {can('PARKING_ALLOCATION_MANAGE') && (
              <Button onClick={() => setAllocating(true)}>
                <Plus /> New allocation
              </Button>
            )}
          </>
        }
      />

      <section aria-label="Parking slots" className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-6">
        <StatCard label="Total slots" value={slots?.total} icon={SquareParking} loading={overview.isLoading} to="/society/parking/slots" hint={slots ? `${slots.inService} in service` : undefined} />
        <StatCard label="Available now" value={slots?.available} icon={CircleParking} tone="success" loading={overview.isLoading} to="/society/parking/slots?view=available" hint="Free, not allocated or reserved" />
        <StatCard label="Allocated" value={slots?.allocated} icon={KeyRound} tone="accent" loading={overview.isLoading} to="/society/parking/slots?view=allocated" hint={slots ? `${slots.unallocated} unallocated` : undefined} />
        <StatCard label="Occupied now" value={slots?.occupied} icon={Car} tone="primary" loading={overview.isLoading} to="/society/parking/slots?view=occupied" hint="Vehicles parked in a slot" />
        <StatCard label="Reserved" value={slots?.reserved} icon={LayoutGrid} tone="warning" loading={overview.isLoading} hint="Allocated or society-reserved" />
        <StatCard label="Out of service" value={slots?.outOfService} icon={Ban} tone="danger" loading={overview.isLoading} to="/society/parking/slots?view=blocked" />
      </section>

      <section aria-label="Vehicles and payments" className="mt-3 grid grid-cols-2 gap-3 sm:mt-4 sm:gap-4 md:grid-cols-3 xl:grid-cols-6">
        <StatCard label="Registered vehicles" value={o?.registeredVehicles} icon={Car} loading={overview.isLoading} to="/society/parking/vehicles" hint={o?.pendingVehicles ? `${o.pendingVehicles} awaiting approval` : 'Approved and active'} />
        <StatCard label="Vehicles inside" value={o?.vehiclesInside} icon={ArrowLeftRight} tone="primary" loading={overview.isLoading} to="/society/parking/sessions?view=inside" hint={o ? `${o.todayEntries} entries · ${o.todayExits} exits today` : undefined} />
        <StatCard label="Pending requests" value={o?.pendingRequests} icon={Inbox} tone="warning" loading={overview.isLoading} to="/society/parking/requests" hint="Slots, permits, visitor parking" />
        <StatCard label="Overstays" value={o?.overstays} icon={Clock} tone="danger" loading={overview.isLoading} to="/society/parking/sessions?view=overstay" hint="Past their permitted time" />
        <MoneyStatCard label="Confirmed revenue today" value={o?.revenueToday} icon={IndianRupee} loading={overview.isLoading} to="/society/parking/payments?view=paid" hint={o ? `This month: ${formatMoney(o.revenueThisMonth)}` : undefined} />
        <MoneyStatCard label="Pending payments" value={o?.pendingAmount} icon={HandCoins} tone="warning" loading={overview.isLoading} to="/society/parking/payments?view=pending" hint={o ? `${o.pendingPayments} not yet confirmed (not revenue)` : undefined} />
      </section>

      <section className="mt-6 grid gap-4 xl:grid-cols-3">
        <ChartCard
          className="xl:col-span-2"
          title="Occupancy by area"
          description="Vehicles parked now against in-service slots; allocation shown separately"
          isLoading={occupancy.isLoading}
          error={occupancy.error}
          onRetry={() => occupancy.refetch()}
          table={{ columns: ['Area', 'Occupied', 'In service', 'Allocated', 'Available'], rows: (occupancy.data?.areas ?? []).map((a) => [a.area.name, a.slots.occupied, a.slots.inService, a.slots.allocated, a.slots.available]) }}
          height={220}
        >
          {occupancy.data?.areas.length ? (
            <div className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
              {occupancy.data.areas.map((a) => (
                <Link key={a.area.id} to={`/society/parking/areas/${a.area.id}`} className="-m-1 rounded-md p-1 hover:bg-surface-muted/60 focus-visible:ring-2 focus-visible:ring-ring">
                  <Meter
                    label={`${a.area.name}${a.active ? '' : ' (inactive)'}`}
                    value={a.slots.occupied}
                    total={a.slots.inService}
                    hint={`${a.occupancyPercent}% occupied · ${a.slots.allocated} allocated · ${a.slots.available} available · ${PARKING_USAGE_LABELS[a.usage]}`}
                  />
                </Link>
              ))}
            </div>
          ) : (
            <p className="py-10 text-center text-sm text-muted-foreground">No parking areas yet. <Link className="font-medium text-primary hover:underline" to="/society/parking/areas">Add an area</Link> to start.</p>
          )}
        </ChartCard>

        <WidgetCard
          title="Overstaying vehicles"
          description="Parked beyond their permitted time"
          viewAllTo="/society/parking/sessions?view=overstay"
          isLoading={overstays.isLoading}
          error={overstays.error}
          onRetry={() => overstays.refetch()}
          isEmpty={overstays.data?.content.length === 0}
          emptyText="No overstays right now."
        >
          <ul className="divide-y divide-border">
            {overstays.data?.content.map((s) => (
              <WidgetRow key={s.id} to={`/society/parking/sessions/${s.id}`}>
                <ShieldAlert className="size-4 shrink-0 text-danger" aria-hidden />
                <span className="min-w-0 flex-1">
                  <Plate number={s.vehicleNumber} />
                  <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                    {VEHICLE_CATEGORY_LABELS[s.category]} · {s.slot?.number ?? 'no slot'} · inside {formatDuration(s.entryAt)}
                  </span>
                </span>
              </WidgetRow>
            ))}
          </ul>
        </WidgetCard>
      </section>

      <section className="mt-6 grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
        {can('VEHICLE_VIEW') && can('VEHICLE_APPROVE') && (
          <WidgetCard
            title="Vehicles awaiting approval"
            viewAllTo="/society/parking/vehicles?view=pending"
            isLoading={pendingVehicles.isLoading}
            error={pendingVehicles.error}
            onRetry={() => pendingVehicles.refetch()}
            isEmpty={pendingVehicles.data?.content.length === 0}
            emptyText="No vehicles waiting. Residents' new registrations appear here."
          >
            <ul className="divide-y divide-border">
              {pendingVehicles.data?.content.map((v) => (
                <WidgetRow key={v.id} to={`/society/parking/vehicles/${v.id}`}>
                  <Plate number={v.registrationNumber} />
                  <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
                    {[v.make, v.model].filter(Boolean).join(' ') || VEHICLE_CATEGORY_LABELS[v.category]} · {v.flat?.label ?? v.ownerName ?? '—'} · {formatRelative(v.registration.submittedAt ?? v.createdAt)}
                  </span>
                </WidgetRow>
              ))}
            </ul>
          </WidgetCard>
        )}
        {can('PARKING_ALLOCATION_MANAGE') && (
          <WidgetCard
            title="Parking requests to decide"
            viewAllTo="/society/parking/requests"
            isLoading={pendingRequests.isLoading}
            error={pendingRequests.error}
            onRetry={() => pendingRequests.refetch()}
            isEmpty={pendingRequests.data?.content.length === 0}
            emptyText="No pending requests."
          >
            <ul className="divide-y divide-border">
              {pendingRequests.data?.content.map((r) => (
                <WidgetRow key={r.id} to={`/society/parking/requests/${r.id}`}>
                  {r.type === 'VISITOR_SLOT' ? <UserRoundCheck className="size-4 shrink-0 text-accent" aria-hidden /> : <Inbox className="size-4 shrink-0 text-warning" aria-hidden />}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-heading">{REQUEST_TYPE_LABELS[r.type]}{r.visitor?.name ? ` · ${r.visitor.name}` : ''}</span>
                    <span className="block truncate text-xs text-muted-foreground">{r.flat?.label} · {r.vehicleNumber ?? 'no vehicle'} · {formatRelative(r.createdAt)}</span>
                  </span>
                </WidgetRow>
              ))}
            </ul>
          </WidgetCard>
        )}
        <WidgetCard
          title="Latest gate movements"
          description={gate.data ? `${gate.data.vehiclesInside} inside · ${gate.data.activePaidSessions} paid sessions running` : undefined}
          viewAllTo="/society/parking/sessions"
          isLoading={gate.isLoading}
          error={gate.error}
          onRetry={() => gate.refetch()}
          isEmpty={gate.data?.recentSessions.length === 0}
          emptyText="No vehicle movements recorded yet."
        >
          <ul className="divide-y divide-border">
            {gate.data?.recentSessions.slice(0, 6).map((s) => (
              <WidgetRow key={s.id} to={`/society/parking/sessions/${s.id}`}>
                <Plate number={s.vehicleNumber} />
                <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
                  {s.exitAt ? `Out ${formatTime(s.exitAt)}` : `In ${formatTime(s.entryAt)}`} · {s.exitGate?.name ?? s.entryGate?.name ?? 'gate'}
                </span>
                <SessionStatusBadge status={s.status} />
              </WidgetRow>
            ))}
          </ul>
        </WidgetCard>
      </section>

      <RegisterVehicleDialog open={registering} onOpenChange={setRegistering} />
      <NewAllocationDialog open={allocating} onOpenChange={setAllocating} />
    </>
  )
}
