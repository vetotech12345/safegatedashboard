import { Calculator, CalendarX, CircleParking, Clock, HandCoins, IndianRupee, MoreHorizontal, Pencil, Plus, Power, ShieldAlert, Ticket } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/feedback/ConfirmDialog'
import { StatCard } from '@/components/feedback/StatCard'
import { InlineAlert, NotAvailable } from '@/components/feedback/States'
import { PageHeader } from '@/components/layout/PageHeader'
import { columnHelper, type Columns } from '@/components/tables/columns'
import { DataTable } from '@/components/tables/DataTable'
import { FilterSelect, TableToolbar } from '@/components/tables/TableToolbar'
import { Badge, type BadgeTone } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Switch } from '@/components/ui/switch'
import { Label } from '@/components/ui/input'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useAccess } from '@/hooks/useAccess'
import { useListParams } from '@/hooks/useListParams'
import { useToday } from '@/hooks/useToday'
import { errorMessage } from '@/services/apiError'
import { optionsFrom } from '@/types/labels'
import { formatDate, formatDateTime } from '@/utils/format'
import { LiveUpdated, MoneyStatCard, MoneyText, PermitStatusBadge, Plate, SlotText } from '../components/ParkingBits'
import { QuotePreviewDialog, RateFormDialog } from '../components/RateDialogs'
import { SessionsTable } from '../components/Tables'
import { LIVE_REFRESH_MS, useGateDashboard, useParkingOverview, useParkingSettings, usePermits, useRates, useSessions, useSessionsReport, useUpdateRate } from '../hooks'
import { BILLING_UNIT_LABELS, RATE_APPLIES_TO_LABELS, VEHICLE_TYPE_LABELS } from '../labels'
import type { BillingUnit, Permit, Rate, RateAppliesTo, SessionScope } from '../types'

const VIEWS: { id: string; label: string; scope?: SessionScope }[] = [
  { id: 'active', label: 'Active paid sessions', scope: 'ACTIVE' },
  { id: 'overstay', label: 'Overstay', scope: 'OVERSTAY' },
  { id: 'all', label: 'All paid sessions', scope: 'HISTORY' },
  { id: 'permits', label: 'Monthly permits' },
]

const permitCol = columnHelper<Permit>()

export function PaidParkingPage() {
  const list = useListParams()
  const { can } = useAccess()
  const today = useToday()
  const settings = useParkingSettings()
  const overview = useParkingOverview()
  const gate = useGateDashboard()
  const todayReport = useSessionsReport({ from: today, to: today, size: 1 })
  const completedToday = useSessionsReport({ from: today, to: today, category: 'PAID', status: 'COMPLETED', size: 1 })
  const overstayPaid = useSessions({ scope: 'OVERSTAY', paid: true, size: 1 }, { live: true })
  const view = VIEWS.find((v) => v.id === list.filters.view) ?? VIEWS[0]
  const sessions = useSessions({ scope: view.scope, paid: true, page: list.page, size: list.size }, { enabled: !!view.scope, live: true })
  const permits = usePermits({ type: 'PAID_MONTHLY', page: list.page, size: list.size }, { enabled: !view.scope })
  const o = overview.data
  const permitColumns = useMemo<Columns<Permit>>(
    () => [
      permitCol.accessor('permitNumber', { header: 'Permit', cell: ({ getValue }) => <span className="font-mono text-xs font-semibold text-heading">{getValue()}</span> }),
      permitCol.accessor('vehicleNumber', { header: 'Vehicle', cell: ({ getValue }) => <Plate number={getValue()} /> }),
      permitCol.display({ id: 'holder', header: 'Holder', cell: ({ row }) => <span className="text-sm">{row.original.holderName ?? '—'}<span className="block text-xs text-muted-foreground">{row.original.flat?.label}</span></span> }),
      permitCol.display({ id: 'slot', header: 'Slot', cell: ({ row }) => <SlotText slot={row.original.slot} /> }),
      permitCol.display({ id: 'valid', header: 'Valid', cell: ({ row }) => <span className="whitespace-nowrap text-sm">{formatDate(row.original.validFrom)} – {row.original.validUntil ? formatDate(row.original.validUntil) : 'no end'}</span> }),
      permitCol.accessor('status', { header: 'Status', cell: ({ getValue }) => <PermitStatusBadge status={getValue()} /> }),
      permitCol.display({
        id: 'pay',
        header: () => <span className="sr-only">Payments</span>,
        meta: { className: 'text-right' },
        cell: ({ row }) => (
          <Button variant="ghost" size="sm" asChild>
            <Link to={`/society/parking/payments?permitId=${row.original.id}&view=all`}>Payments</Link>
          </Button>
        ),
      }),
    ],
    [],
  )

  return (
    <>
      <PageHeader
        title="Paid parking"
        description={
          <>
            Paid visitor and public parking, priced by the server from the rate plans.{' '}
            <LiveUpdated updatedAt={overview.dataUpdatedAt} intervalSeconds={30} fetching={overview.isFetching} />
          </>
        }
        actions={
          <>
            {can('PARKING_RATE_MANAGE') && <Button variant="outline" asChild><Link to="/society/parking/rates"><Ticket /> Rate plans</Link></Button>}
            {(can('PARKING_PAYMENT_RECORD') || can('PARKING_PAYMENT_MANAGE')) && <Button asChild><Link to="/society/parking/payments"><HandCoins /> Payments</Link></Button>}
          </>
        }
      />
      {settings.data && !settings.data.paidParkingEnabled && (
        <InlineAlert tone="warning" className="mb-4" title="Paid parking is switched off">Guards cannot start new paid sessions. <Link className="font-medium underline" to="/society/parking/settings">Open parking settings</Link></InlineAlert>
      )}
      <section aria-label="Paid parking statistics" className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4">
        <StatCard label="Active paid sessions" value={gate.data?.activePaidSessions} icon={CircleParking} tone="primary" loading={gate.isLoading} />
        <StatCard label="Paid entries today" value={todayReport.data?.paidSessions} icon={Clock} tone="accent" loading={todayReport.isLoading} />
        <StatCard label="Completed today" value={completedToday.data?.sessions.totalElements} icon={Clock} loading={completedToday.isLoading} hint="Paid sessions entered and closed today" />
        <StatCard label="Overstay sessions" value={overstayPaid.data?.totalElements} icon={ShieldAlert} tone="danger" loading={overstayPaid.isLoading} />
        <MoneyStatCard label="Confirmed revenue today" value={o?.revenueToday} icon={IndianRupee} loading={overview.isLoading} hint="Confirmed payments only" />
        <MoneyStatCard label="Confirmed revenue this month" value={o?.revenueThisMonth} icon={IndianRupee} loading={overview.isLoading} hint="Pending and failed payments excluded" />
        <MoneyStatCard label="Outstanding payments" value={o?.pendingAmount} icon={HandCoins} tone="warning" loading={overview.isLoading} to="/society/parking/payments?view=pending" hint={o ? `${o.pendingPayments} pending` : undefined} />
        <StatCard label="Expired permits" value={o?.expiredPermits} icon={CalendarX} tone="neutral" loading={overview.isLoading} to="/society/parking/permits?status=EXPIRED" />
      </section>

      <Tabs className="mt-6" value={view.id} onValueChange={(v) => list.setFilter('view', v === 'active' ? undefined : v)}>
        <TabsList className="mb-4">
          {VIEWS.map((v) => <TabsTrigger key={v.id} value={v.id}>{v.label}</TabsTrigger>)}
        </TabsList>
      </Tabs>
      {view.scope ? (
        <>
          <SessionsTable query={sessions} variant="paid" onPageChange={list.setPage} onSizeChange={list.setSize} emptyTitle={view.scope === 'ACTIVE' ? 'No paid sessions running' : 'No paid sessions'} caption="Paid parking sessions" />
          {view.scope === 'HISTORY' && <NotAvailable title="Completed sessions only" className="mt-3">The backend cannot filter sessions by status yet (MISSING_PARKING_BACKEND_APIS MP-7); the status column shows which sessions are completed.</NotAvailable>}
          <p className="mt-3 text-xs text-muted-foreground">Charges of running sessions are the server's estimate until exit; the final charge is fixed when the guard records the exit. Refreshes every {LIVE_REFRESH_MS / 1000} s.</p>
        </>
      ) : (
        <DataTable
          caption="Paid monthly permits"
          columns={permitColumns}
          data={permits.data?.content}
          getRowId={(p) => p.id}
          isLoading={permits.isLoading}
          isFetching={permits.isFetching}
          error={permits.error}
          onRetry={() => permits.refetch()}
          emptyTitle="No paid monthly permits"
          emptyDescription="Residents request paid permits in the app; approved requests appear here and activate once paid."
          pagination={permits.data && { page: permits.data.number, size: permits.data.size, totalElements: permits.data.totalElements, totalPages: permits.data.totalPages, onPageChange: list.setPage, onSizeChange: list.setSize }}
        />
      )}
    </>
  )
}

// ================================================================ rates

const rCol = columnHelper<Rate>()

function rateState(rate: Rate, now = Date.now()): { label: string; tone: BadgeTone } {
  if (!rate.active) return { label: 'Inactive', tone: 'neutral' }
  if (rate.effectiveFrom && Date.parse(rate.effectiveFrom) > now) return { label: 'Scheduled', tone: 'accent' }
  if (rate.effectiveUntil && Date.parse(rate.effectiveUntil) <= now) return { label: 'Ended', tone: 'neutral' }
  return { label: 'In effect', tone: 'success' }
}

export function RatesPage() {
  const list = useListParams()
  const { can } = useAccess()
  const canManage = can('PARKING_RATE_MANAGE')
  const settings = useParkingSettings()
  const [showInactive, setShowInactive] = useState(true)
  const rates = useRates({ includeInactive: showInactive, billingUnit: list.filters.billingUnit as BillingUnit | undefined, appliesTo: list.filters.appliesTo as RateAppliesTo | undefined })
  const update = useUpdateRate()
  const [editing, setEditing] = useState<Rate | null>(null)
  const [creating, setCreating] = useState(false)
  const [previewing, setPreviewing] = useState<Rate | null>(null)
  const [toggling, setToggling] = useState<Rate | null>(null)

  const columns = useMemo<Columns<Rate>>(
    () => [
      rCol.accessor('name', {
        header: 'Rate plan',
        cell: ({ row }) => (
          <span>
            <span className="font-medium text-heading">{row.original.name}</span>
            <span className="block font-mono text-xs text-muted-foreground">{row.original.code}</span>
          </span>
        ),
      }),
      rCol.accessor('appliesTo', { header: 'For', cell: ({ row }) => <span className="text-sm">{RATE_APPLIES_TO_LABELS[row.original.appliesTo]}<span className="block text-xs text-muted-foreground">{row.original.vehicleType ? VEHICLE_TYPE_LABELS[row.original.vehicleType] : 'All vehicles'}{row.original.area ? ` · ${row.original.area.name}` : ''}</span></span> }),
      rCol.accessor('amount', {
        header: 'Base rate',
        cell: ({ row }) => (
          <span className="whitespace-nowrap">
            <MoneyText value={row.original.amount} className="font-semibold text-heading" />
            <span className="block text-xs text-muted-foreground">{BILLING_UNIT_LABELS[row.original.billingUnit]}</span>
          </span>
        ),
      }),
      rCol.display({
        id: 'terms',
        header: 'Terms',
        cell: ({ row }) => {
          const r = row.original
          const parts = [r.freeMinutes ? `${r.freeMinutes} min free` : null, r.gracePeriodMinutes ? `${r.gracePeriodMinutes} min grace` : null]
          return (
            <span className="text-xs text-muted-foreground">
              {parts.filter(Boolean).join(' · ') || 'No free time'}
              {r.maxPerDay && <span className="block">Daily cap <MoneyText value={r.maxPerDay} /></span>}
              {r.overstayHourlyRate && <span className="block">Overstay <MoneyText value={r.overstayHourlyRate} />/h</span>}
            </span>
          )
        },
      }),
      rCol.accessor('taxPercent', { header: 'Tax', meta: { hideOnTablet: true }, cell: ({ row }) => <span className="text-sm">{row.original.taxPercent ? (row.original.taxLabel ?? `${Number(row.original.taxPercent)}%`) : 'None'}</span> }),
      rCol.display({ id: 'validity', header: 'Effective', meta: { hideOnTablet: true }, cell: ({ row }) => <span className="whitespace-nowrap text-xs">{row.original.effectiveFrom ? formatDateTime(row.original.effectiveFrom) : '—'}<span className="block text-muted-foreground">{row.original.effectiveUntil ? `until ${formatDateTime(row.original.effectiveUntil)}` : 'no end'}</span></span> }),
      rCol.accessor('active', {
        header: 'Status',
        cell: ({ row }) => {
          const state = rateState(row.original)
          return <Badge tone={state.tone} dot>{state.label}</Badge>
        },
      }),
      rCol.display({
        id: 'actions',
        header: () => <span className="sr-only">Actions</span>,
        meta: { className: 'text-right' },
        cell: ({ row }) => (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${row.original.code}`}><MoreHorizontal /></Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuItem onSelect={() => setPreviewing(row.original)} disabled={rateState(row.original).label !== 'In effect'}><Calculator /> Preview fee</DropdownMenuItem>
              {canManage && <DropdownMenuItem onSelect={() => setEditing(row.original)}><Pencil /> Edit</DropdownMenuItem>}
              {canManage && <DropdownMenuItem onSelect={() => setToggling(row.original)}><Power /> {row.original.active ? 'Deactivate' : 'Activate'}</DropdownMenuItem>}
            </DropdownMenuContent>
          </DropdownMenu>
        ),
      }),
    ],
    [canManage],
  )

  return (
    <>
      <PageHeader
        title="Parking rates"
        description="Rate plans the server uses for quotes and paid sessions. Changes apply to new sessions; running sessions keep the price they started with."
        actions={canManage && <Button onClick={() => setCreating(true)}><Plus /> New rate plan</Button>}
      />
      {settings.data && !settings.data.paidParkingEnabled && <InlineAlert tone="warning" className="mb-4">Paid parking is switched off in the parking settings, so these rates are not used at the gate right now.</InlineAlert>}
      <TableToolbar showReset={!!(list.filters.billingUnit || list.filters.appliesTo)} onReset={() => list.setFilters({ billingUnit: undefined, appliesTo: undefined })}>
        <FilterSelect label="Billing" value={list.filters.billingUnit} onChange={(v) => list.setFilter('billingUnit', v)} options={optionsFrom(BILLING_UNIT_LABELS)} />
        <FilterSelect label="For" value={list.filters.appliesTo} onChange={(v) => list.setFilter('appliesTo', v)} options={optionsFrom(RATE_APPLIES_TO_LABELS)} />
        <div className="flex items-center gap-2">
          <Switch id="show-inactive" checked={showInactive} onCheckedChange={setShowInactive} />
          <Label htmlFor="show-inactive" className="font-normal">Include inactive and ended rates</Label>
        </div>
      </TableToolbar>
      <DataTable
        caption="Parking rate plans"
        columns={columns}
        data={rates.data}
        getRowId={(r) => r.id}
        isLoading={rates.isLoading}
        isFetching={rates.isFetching}
        error={rates.error}
        onRetry={() => rates.refetch()}
        filtered={!!(list.filters.billingUnit || list.filters.appliesTo)}
        emptyTitle="No rate plans yet"
        emptyDescription="Create an hourly, daily or monthly rate for paid parking."
        renderCard={(r) => (
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium text-heading">{r.name}</span>
              <Badge tone={rateState(r).tone} dot>{rateState(r).label}</Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              <MoneyText value={r.amount} className="font-semibold text-heading" /> {BILLING_UNIT_LABELS[r.billingUnit].toLowerCase()} · {RATE_APPLIES_TO_LABELS[r.appliesTo]} · {r.vehicleType ? VEHICLE_TYPE_LABELS[r.vehicleType] : 'all vehicles'}
            </p>
            <div className="flex gap-2 pt-1">
              <Button size="sm" variant="outline" onClick={() => setPreviewing(r)} disabled={rateState(r).label !== 'In effect'}><Calculator /> Preview</Button>
              {canManage && <Button size="sm" variant="outline" onClick={() => setEditing(r)}><Pencil /> Edit</Button>}
            </div>
          </div>
        )}
      />
      <NotAvailable title="Rate history" className="mt-4">Earlier versions of a rate are not available as a list yet (MISSING_PARKING_BACKEND_APIS MP-8). Each change is recorded in the audit log as PARKING_RATE_UPDATED.</NotAvailable>
      <RateFormDialog rate={editing} open={creating || !!editing} onOpenChange={(o) => { if (!o) { setCreating(false); setEditing(null) } }} />
      <QuotePreviewDialog rate={previewing} onOpenChange={(o) => !o && setPreviewing(null)} />
      <ConfirmDialog
        open={!!toggling}
        onOpenChange={(o) => !o && setToggling(null)}
        title={toggling?.active ? `Deactivate ${toggling?.code}?` : `Activate ${toggling?.code}?`}
        description={toggling?.active ? 'New paid sessions and quotes can no longer use this rate. Running sessions keep their price.' : 'The rate can be used for new paid sessions and quotes again (within its validity).'}
        confirmLabel={toggling?.active ? 'Deactivate' : 'Activate'}
        destructive={toggling?.active}
        loading={update.isPending}
        onConfirm={() =>
          toggling &&
          update.mutate({ id: toggling.id, body: { active: !toggling.active } }, { onSuccess: (r) => { toast.success(`${r.code} ${r.active ? 'activated' : 'deactivated'}`); setToggling(null) }, onError: (e) => toast.error(errorMessage(e)) })
        }
      />
    </>
  )
}
