import {
  ArrowLeftRight,
  Building,
  Car,
  Check,
  DoorOpen,
  Home,
  Inbox,
  Megaphone,
  MessageSquareWarning,
  Package,
  ShieldCheck,
  SquareParking,
  UserPlus,
  UserRound,
  Users,
  X,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { BarList } from '@/components/charts/BarList'
import { ChartCard } from '@/components/charts/ChartCard'
import { TrendChart } from '@/components/charts/TrendChart'
import { ConfirmDialog } from '@/components/feedback/ConfirmDialog'
import { StatCard } from '@/components/feedback/StatCard'
import { StatusBadge } from '@/components/feedback/StatusBadge'
import { PageHeader } from '@/components/layout/PageHeader'
import { Avatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { useComplaints } from '@/features/complaints/hooks'
import { useDeliveries } from '@/features/deliveries/hooks'
import { useNotices } from '@/features/notices/hooks'
import { useParkingOverview } from '@/features/parking/hooks'
import { useAdminDashboard, useComplaintReport, useDeliveryReport, useVisitorReport } from '@/features/reports/hooks'
import type { DailyCount } from '@/features/reports/types'
import { useApproveResident, useRejectResident, useResidents } from '@/features/residents/hooks'
import { useTowers } from '@/features/towers/hooks'
import { useVisitors } from '@/features/visitors/hooks'
import { useAccess } from '@/hooks/useAccess'
import { errorMessage } from '@/services/apiError'
import { COMPLAINT_STATUS_LABELS, DELIVERY_CATEGORY_LABELS, NOTICE_CATEGORY_LABELS, VISITOR_STATUS_LABELS, labelOf } from '@/types/labels'
import { daysAgo, formatPercent, formatRelative, formatShortDay, formatTime, toLocalDateString } from '@/utils/format'
import { NOTICE_WORK } from '@/utils/permissions'
import { useToday } from '@/hooks/useToday'
import { WidgetCard, WidgetRow } from '../components/Widgets'

/** Sums daily counts into 7-day weeks ending on the last day (oldest first). */
function toWeeks(daily: DailyCount[]) {
  const weeks: { label: string; value: number }[] = []
  for (let end = daily.length; end > 0; end -= 7) {
    const slice = daily.slice(Math.max(0, end - 7), end)
    weeks.unshift({ label: `${formatShortDay(slice[0].date)}`, value: slice.reduce((s, d) => s + d.total, 0) })
  }
  return weeks
}

export function SocietyDashboardPage() {
  const { societyName, can } = useAccess()
  const dashboard = useAdminDashboard()
  const parking = useParkingOverview({ enabled: can('PARKING_REPORT_VIEW') })
  const po = parking.data
  const towers = useTowers()
  const today = useToday()
  const visitorRange = { from: toLocalDateString(daysAgo(55)), to: today }
  const shortRange = { from: toLocalDateString(daysAgo(13)), to: today }
  const visitorReport = useVisitorReport(visitorRange)
  const deliveryReport = useDeliveryReport(shortRange)
  const complaintReport = useComplaintReport({ from: toLocalDateString(daysAgo(29)), to: today })
  // Widgets of modules the role cannot read are left out (their lists would be refused).
  const seesVisitors = can('VISITOR_LOG_VIEW')
  const seesDeliveries = can('DELIVERY_LOG_VIEW')
  const seesResidents = can('RESIDENT_VIEW')
  const seesComplaints = can('COMPLAINT_VIEW')
  const seesNotices = NOTICE_WORK.some(can)
  const canApproveResidents = can('RESIDENT_APPROVE')
  const recentVisitors = useVisitors({ scope: 'HISTORY', size: 6 }, { enabled: seesVisitors })
  const insideVisitors = useVisitors({ scope: 'INSIDE', size: 5 }, { enabled: seesVisitors })
  const activeDeliveries = useDeliveries({ scope: 'ACTIVE', size: 5 }, { enabled: seesDeliveries })
  const pendingResidents = useResidents({ status: 'PENDING', size: 5 }, { enabled: seesResidents })
  const complaints = useComplaints({ size: 5, sort: 'createdAt,desc' }, { enabled: seesComplaints })
  const notices = useNotices({ includeDrafts: true, size: 4 }, { enabled: seesNotices })
  const approve = useApproveResident()
  const reject = useRejectResident()
  const [rejecting, setRejecting] = useState<{ id: string; name: string } | null>(null)

  const d = dashboard.data
  const quickActions = [
    { to: '/society/residents?new=1', label: 'Add resident', icon: UserPlus, allowed: can('RESIDENT_CREATE') },
    { to: '/society/guards?new=1', label: 'Add guard', icon: ShieldCheck, allowed: can('GUARD_CREATE') },
    { to: '/society/notices/new', label: 'New notice', icon: Megaphone, allowed: can('NOTICE_CREATE') },
    { to: '/society/visitors?view=pending', label: 'Pending visitors', icon: UserRound, allowed: seesVisitors },
    { to: '/society/complaints?status=OPEN', label: 'Open complaints', icon: MessageSquareWarning, allowed: seesComplaints },
    { to: '/society/towers', label: 'Towers & flats', icon: Building, allowed: can('STRUCTURE_MANAGE') },
    { to: '/society/parking/vehicles?view=pending', label: 'Vehicle approvals', icon: Car, allowed: can('VEHICLE_VIEW') && can('VEHICLE_APPROVE') },
    { to: '/society/parking/requests', label: 'Parking requests', icon: Inbox, allowed: can('PARKING_ALLOCATION_MANAGE') },
  ].filter((a) => a.allowed)
  const daily = useMemo(() => (visitorReport.data?.daily ?? []).slice(-14).map((x) => ({ label: formatShortDay(x.date), value: x.total })), [visitorReport.data])
  const weekly = useMemo(() => toWeeks(visitorReport.data?.daily ?? []), [visitorReport.data])
  const deliveriesDaily = useMemo(() => (deliveryReport.data?.daily ?? []).map((x) => ({ label: formatShortDay(x.date), value: x.total })), [deliveryReport.data])
  const complaintStatus = useMemo(
    () => (['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED'] as const).map((st) => ({ key: st, label: COMPLAINT_STATUS_LABELS[st], value: complaintReport.data?.byStatus[st] ?? 0, to: `/society/complaints?status=${st}` })),
    [complaintReport.data],
  )

  return (
    <>
      <PageHeader
        title={societyName ?? 'Society dashboard'}
        description={
          dashboard.dataUpdatedAt
            ? `Live overview · updated ${formatTime(new Date(dashboard.dataUpdatedAt))} · refreshes every 30 seconds`
            : 'Live overview of your society'
        }
        actions={
          <>
            <Button variant="outline" asChild>
              <Link to="/society/notices/new">
                <Megaphone /> Publish notice
              </Link>
            </Button>
            <Button asChild>
              <Link to="/society/residents?new=1">
                <UserPlus /> Add resident
              </Link>
            </Button>
          </>
        }
      />

      <section aria-label="Society statistics" className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-5">
        <StatCard label="Towers" value={towers.data?.length} icon={Building} loading={towers.isLoading} to="/society/towers" />
        <StatCard label="Total flats" value={d?.totalFlats} icon={Home} tone="accent" loading={dashboard.isLoading} to="/society/flats" />
        <StatCard label="Occupied flats" value={d?.occupiedFlats} icon={Home} tone="success" loading={dashboard.isLoading} hint={d ? `${formatPercent(d.occupiedFlats, d.totalFlats)} occupancy` : undefined} />
        <StatCard label="Active residents" value={d?.activeResidents} icon={Users} loading={dashboard.isLoading} to="/society/residents" hint={d?.pendingResidentRequests ? `${d.pendingResidentRequests} awaiting approval` : undefined} />
        <StatCard label="Active guards" value={d?.activeGuards} icon={ShieldCheck} tone="primary" loading={dashboard.isLoading} to="/society/guards" hint={d ? `${d.guardsOnDuty} on duty now` : undefined} />
        <StatCard label="Visitors today" value={d?.visitorsToday} icon={UserRound} tone="accent" loading={dashboard.isLoading} to="/society/visitors?view=today" />
        <StatCard label="Visitors inside" value={d?.visitorsInside} icon={DoorOpen} tone="primary" loading={dashboard.isLoading} to="/society/visitors?view=inside" />
        <StatCard label="Pending visitor approvals" value={d?.pendingVisitorApprovals} icon={UserRound} tone="warning" loading={dashboard.isLoading} to="/society/visitors?view=pending" hint="Residents decide in the app" />
        <StatCard label="Pending deliveries" value={d?.pendingDeliveryApprovals} icon={Package} tone="warning" loading={dashboard.isLoading} to="/society/deliveries?view=pending" hint={d ? `${d.deliveriesToday} deliveries today` : undefined} />
        <StatCard label="Open complaints" value={d?.openComplaints} icon={MessageSquareWarning} tone="danger" loading={dashboard.isLoading} to="/society/complaints?status=OPEN" hint={d ? `${d.inProgressComplaints} in progress` : undefined} />
      </section>

      {can('PARKING_REPORT_VIEW') && (
        <section aria-label="Parking statistics" className="mt-3 grid grid-cols-2 gap-3 sm:mt-4 sm:gap-4 md:grid-cols-4">
          <StatCard label="Registered vehicles" value={po?.registeredVehicles} icon={Car} loading={parking.isLoading} to="/society/parking/vehicles" hint={po?.pendingVehicles ? `${po.pendingVehicles} awaiting approval` : 'Approved and active'} />
          <StatCard label="Parking slots" value={po?.slots.total} icon={SquareParking} tone="accent" loading={parking.isLoading} to="/society/parking/slots" hint={po ? `${po.slots.available} available · ${po.slots.allocated} allocated` : undefined} />
          <StatCard label="Parking requests" value={po?.pendingRequests} icon={Inbox} tone="warning" loading={parking.isLoading} to="/society/parking/requests" hint="Waiting for a decision" />
          <StatCard label="Vehicles inside" value={po?.vehiclesInside} icon={ArrowLeftRight} tone="primary" loading={parking.isLoading} to="/society/parking/sessions?view=inside" hint={po ? `${po.todayEntries} entries · ${po.todayExits} exits today` : undefined} />
        </section>
      )}

      <section className="mt-6 grid gap-4 xl:grid-cols-3">
        <ChartCard
          className="xl:col-span-2"
          title="Daily visitor entries"
          description="Visitor requests per day, last 14 days"
          isLoading={visitorReport.isLoading}
          isFetching={visitorReport.isFetching}
          error={visitorReport.error}
          onRetry={() => visitorReport.refetch()}
          table={{ columns: ['Day', 'Visitors'], rows: daily.map((x) => [x.label, x.value]) }}
        >
          <TrendChart data={daily} valueLabel="visitors" />
        </ChartCard>
        <ChartCard
          title="Weekly visitor trend"
          description="Visitors per week, last 8 weeks (week starting)"
          isLoading={visitorReport.isLoading}
          isFetching={visitorReport.isFetching}
          error={visitorReport.error}
          onRetry={() => visitorReport.refetch()}
          table={{ columns: ['Week starting', 'Visitors'], rows: weekly.map((x) => [x.label, x.value]) }}
        >
          <TrendChart data={weekly} kind="column" valueLabel="visitors" />
        </ChartCard>
        <ChartCard
          title="Complaint status"
          description="Complaints raised in the last 30 days, by current status"
          isLoading={complaintReport.isLoading}
          error={complaintReport.error}
          onRetry={() => complaintReport.refetch()}
          table={{ columns: ['Status', 'Complaints'], rows: complaintStatus.map((x) => [x.label, x.value]) }}
          height={200}
        >
          <BarList items={complaintStatus} sort={false} emptyText="No complaints raised in the last 30 days." />
        </ChartCard>
        <ChartCard
          className="xl:col-span-2"
          title="Delivery activity"
          description="Deliveries per day, last 14 days"
          isLoading={deliveryReport.isLoading}
          isFetching={deliveryReport.isFetching}
          error={deliveryReport.error}
          onRetry={() => deliveryReport.refetch()}
          table={{ columns: ['Day', 'Deliveries'], rows: deliveriesDaily.map((x) => [x.label, x.value]) }}
          height={220}
        >
          <TrendChart data={deliveriesDaily} kind="column" valueLabel="deliveries" slot={1} height={220} />
        </ChartCard>
      </section>

      <section className="mt-6 grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
        {seesResidents && (
        <WidgetCard
          title="Pending resident approvals"
          viewAllTo="/society/residents/pending"
          isLoading={pendingResidents.isLoading}
          error={pendingResidents.error}
          onRetry={() => pendingResidents.refetch()}
          isEmpty={pendingResidents.data?.content.length === 0}
          emptyText="No requests waiting. New tenant and co-resident requests from flat owners appear here."
        >
          <ul className="divide-y divide-border">
            {pendingResidents.data?.content.map((r) => (
              <li key={r.id} className="flex items-center gap-3 px-5 py-2.5">
                <Avatar name={r.name} size="sm" />
                <Link to={`/society/residents/${r.id}`} className="min-w-0 flex-1 hover:underline">
                  <span className="block truncate text-sm font-medium text-heading">{r.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {r.flat.label} · {r.occupancy === 'TENANT' ? 'Tenant' : 'Owner'} · {formatRelative(r.createdAt)}
                  </span>
                </Link>
                {canApproveResidents && (
                <>
                <Button
                  size="icon-sm"
                  variant="outline"
                  aria-label={`Approve ${r.name}`}
                  title="Approve"
                  loading={approve.isPending && approve.variables === r.id}
                  onClick={() =>
                    approve.mutate(r.id, {
                      onSuccess: () => toast.success(`${r.name} approved for ${r.flat.label}`),
                      onError: (e) => toast.error(errorMessage(e)),
                    })
                  }
                >
                  <Check className="text-success" />
                </Button>
                <Button size="icon-sm" variant="outline" aria-label={`Reject ${r.name}`} title="Reject" onClick={() => setRejecting({ id: r.id, name: r.name })}>
                  <X className="text-danger" />
                </Button>
                </>
                )}
              </li>
            ))}
          </ul>
        </WidgetCard>
        )}

        {seesVisitors && (
        <WidgetCard
          title="Recent visitors"
          viewAllTo="/society/visitors"
          isLoading={recentVisitors.isLoading}
          error={recentVisitors.error}
          onRetry={() => recentVisitors.refetch()}
          isEmpty={recentVisitors.data?.content.length === 0}
          emptyText="No visitors yet."
        >
          <ul className="divide-y divide-border">
            {recentVisitors.data?.content.map((v) => (
              <WidgetRow key={v.id} to={`/society/visitors/${v.id}`}>
                <Avatar name={v.name} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-heading">{v.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {v.flat.label} · {v.gate?.name ?? 'Invitation'} · {formatRelative(v.requestedAt)}
                  </span>
                </span>
                <StatusBadge status={v.status} labels={VISITOR_STATUS_LABELS} />
              </WidgetRow>
            ))}
          </ul>
        </WidgetCard>
        )}

        {seesComplaints && (
        <WidgetCard
          title="Latest complaints"
          viewAllTo="/society/complaints"
          isLoading={complaints.isLoading}
          error={complaints.error}
          onRetry={() => complaints.refetch()}
          isEmpty={complaints.data?.content.length === 0}
          emptyText="No complaints."
        >
          <ul className="divide-y divide-border">
            {complaints.data?.content.map((c) => (
              <WidgetRow key={c.id} to={`/society/complaints/${c.id}`}>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-heading">{c.title}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {c.ticketNumber} · {c.flat.label} · {formatRelative(c.createdAt)}
                  </span>
                </span>
                <StatusBadge status={c.status} labels={COMPLAINT_STATUS_LABELS} />
              </WidgetRow>
            ))}
          </ul>
        </WidgetCard>
        )}

        {(seesVisitors || seesDeliveries) && (
        <WidgetCard
          title="Security gate activity"
          description="Inside the premises right now"
          viewAllTo="/society/visitors?view=inside"
          isLoading={insideVisitors.isLoading || activeDeliveries.isLoading}
          error={insideVisitors.error ?? activeDeliveries.error}
          isEmpty={!insideVisitors.data?.content.length && !activeDeliveries.data?.content.length}
          emptyText="No visitors or delivery agents inside."
        >
          <ul className="divide-y divide-border">
            {insideVisitors.data?.content.map((v) => (
              <WidgetRow key={v.id} to={`/society/visitors/${v.id}`}>
                <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary">
                  <UserRound className="size-3.5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm text-heading">{v.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {v.flat.label} · entered {formatTime(v.entryAt)} at {v.gate?.name ?? 'gate'}
                  </span>
                </span>
              </WidgetRow>
            ))}
            {activeDeliveries.data?.content.map((dl) => (
              <WidgetRow key={dl.id} to={`/society/deliveries/${dl.id}`}>
                <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent">
                  <Package className="size-3.5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm text-heading">
                    {dl.company} · {labelOf(DELIVERY_CATEGORY_LABELS, dl.category)}
                  </span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {dl.flat.label} · {dl.status === 'ENTERED' ? `inside since ${formatTime(dl.entryAt)}` : 'approved, at the gate'}
                  </span>
                </span>
              </WidgetRow>
            ))}
          </ul>
        </WidgetCard>
        )}

        {seesNotices && (
        <WidgetCard
          title="Recent notices"
          viewAllTo="/society/notices"
          isLoading={notices.isLoading}
          error={notices.error}
          onRetry={() => notices.refetch()}
          isEmpty={notices.data?.content.length === 0}
          emptyText="No notices yet."
        >
          <ul className="divide-y divide-border">
            {notices.data?.content.map((n) => (
              <WidgetRow key={n.id} to={`/society/notices/${n.id}`}>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-heading">{n.title}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {labelOf(NOTICE_CATEGORY_LABELS, n.category)} · {n.publishedAt ? formatRelative(n.publishedAt) : 'not published'}
                  </span>
                </span>
                <StatusBadge status={n.status} />
              </WidgetRow>
            ))}
          </ul>
        </WidgetCard>
        )}

        {quickActions.length > 0 && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle>Quick actions</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-2 pt-0">
            {quickActions.map(({ to, label, icon: Icon }) => (
              <Link
                key={to}
                to={to}
                className="flex flex-col items-start gap-2 rounded-lg border border-border p-3 text-sm font-medium text-heading transition-colors hover:border-primary/40 hover:bg-primary-soft/40 focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Icon className="size-4 text-primary" /> {label}
              </Link>
            ))}
          </CardContent>
        </Card>
        )}
      </section>

      <ConfirmDialog
        open={!!rejecting}
        onOpenChange={(open) => !open && setRejecting(null)}
        title={`Reject ${rejecting?.name ?? ''}?`}
        description="The request is closed and the flat owner is informed. This cannot be undone."
        confirmLabel="Reject request"
        destructive
        reasonLabel="Reason"
        loading={reject.isPending}
        onConfirm={(reason) =>
          rejecting &&
          reject.mutate(
            { id: rejecting.id, reason },
            {
              onSuccess: () => {
                toast.success('Request rejected')
                setRejecting(null)
              },
              onError: (e) => toast.error(errorMessage(e)),
            },
          )
        }
      />
    </>
  )
}
