import { ArrowDownToLine, ArrowLeftRight, ArrowUpFromLine, Ban, Car, Clock, Download, HandCoins, ReceiptText, ShieldAlert, UserRoundCheck, Warehouse } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/feedback/ConfirmDialog'
import { DetailList } from '@/components/feedback/DetailList'
import { StatCard } from '@/components/feedback/StatCard'
import { ErrorState, InlineAlert, PageSkeleton } from '@/components/feedback/States'
import { Timeline } from '@/components/feedback/Timeline'
import { PageHeader } from '@/components/layout/PageHeader'
import { FilterSelect, SearchInput, TableToolbar } from '@/components/tables/TableToolbar'
import { Badge } from '@/components/ui/badge'
import { ExportButton } from '@/components/tables/ExportButton'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useAccess } from '@/hooks/useAccess'
import { useListParams } from '@/hooks/useListParams'
import { errorMessage } from '@/services/apiError'
import { optionsFrom } from '@/types/labels'
import { downloadCsv } from '@/utils/csv'
import { formatDateTime, formatDuration } from '@/utils/format'
import { ChargeStatusBadge, LiveUpdated, MoneyText, Plate, SessionStatusBadge, SlotText } from '../components/ParkingBits'
import { ManualPaymentDialog, type PaymentTarget } from '../components/PaymentDialogs'
import { PaymentsTable, SessionsTable } from '../components/Tables'
import { LIVE_REFRESH_MS, useCancelSession, useGateDashboard, usePayments, useSession, useSessions, useWaiveCharge } from '../hooks'
import { VEHICLE_CATEGORY_LABELS, VEHICLE_TYPE_LABELS } from '../labels'
import { isZero } from '../money'
import { localDateRangeToInstants } from '../time'
import type { SessionScope, VehicleCategory } from '../types'

const VIEWS: { id: string; label: string; scope: SessionScope }[] = [
  { id: 'history', label: 'All movements', scope: 'HISTORY' },
  { id: 'inside', label: 'Inside now', scope: 'ACTIVE' },
  { id: 'overstay', label: 'Overstay', scope: 'OVERSTAY' },
]

function useInsideCount(category: VehicleCategory) {
  return useSessions({ scope: 'ACTIVE', category, size: 1 }, { live: true })
}

export function VehicleMovementsPage() {
  const list = useListParams()
  const view = VIEWS.find((v) => v.id === list.filters.view) ?? VIEWS[0]
  const range = list.filters.from && list.filters.to ? localDateRangeToInstants(list.filters.from, list.filters.to) : list.filters.from ? localDateRangeToInstants(list.filters.from, list.filters.from) : null
  const sessions = useSessions(
    { scope: view.scope, category: list.filters.category as VehicleCategory | undefined, q: list.q || undefined, from: range?.from, to: list.filters.to || list.filters.from ? range?.to : undefined, page: list.page, size: list.size },
    { live: true },
  )
  const gate = useGateDashboard()
  const resident = useInsideCount('RESIDENT')
  const visitor = useInsideCount('VISITOR')
  const paid = useInsideCount('PAID')
  const g = gate.data
  const counted = [resident, visitor, paid].every((q) => q.data)
  const otherInside = g && counted ? Math.max(0, g.vehiclesInside - (resident.data!.totalElements + visitor.data!.totalElements + paid.data!.totalElements)) : undefined
  const filtered = !!(list.q || list.filters.category || list.filters.from || list.filters.to)

  return (
    <>
      <PageHeader
        title="Vehicle entry / exit"
        description={
          <>
            Gate movements recorded by guards in the app. Admins can view them and correct a wrong entry; they cannot record or override entries or exits.{' '}
            <LiveUpdated updatedAt={sessions.dataUpdatedAt} intervalSeconds={LIVE_REFRESH_MS / 1000} fetching={sessions.isFetching} />
          </>
        }
      />
      <section aria-label="Gate statistics" className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4">
        <StatCard label="Vehicles inside" value={g?.vehiclesInside} icon={ArrowLeftRight} tone="primary" loading={gate.isLoading} to="/society/parking/sessions?view=inside" />
        <StatCard label="Entries today" value={g?.todayEntries} icon={ArrowDownToLine} tone="accent" loading={gate.isLoading} />
        <StatCard label="Exits today" value={g?.todayExits} icon={ArrowUpFromLine} loading={gate.isLoading} />
        <StatCard label="Overstay" value={g?.overstayCount} icon={ShieldAlert} tone="danger" loading={gate.isLoading} to="/society/parking/sessions?view=overstay" />
      </section>
      <section aria-label="Vehicles inside by category" className="mt-3 grid grid-cols-2 gap-3 sm:mt-4 sm:gap-4 md:grid-cols-4">
        <StatCard label="Resident vehicles inside" value={resident.data?.totalElements} icon={Car} loading={resident.isLoading} to="/society/parking/sessions?view=inside&category=RESIDENT" />
        <StatCard label="Visitor vehicles inside" value={visitor.data?.totalElements} icon={UserRoundCheck} tone="accent" loading={visitor.isLoading} to="/society/parking/sessions?view=inside&category=VISITOR" />
        <StatCard label="Paid vehicles inside" value={paid.data?.totalElements} icon={HandCoins} tone="warning" loading={paid.isLoading} to="/society/parking/sessions?view=inside&category=PAID" />
        <StatCard label="Society, staff & service inside" value={otherInside} icon={Warehouse} tone="neutral" loading={!counted || gate.isLoading} hint="Includes emergency vehicles" />
      </section>

      <Tabs className="mt-6" value={view.id} onValueChange={(v) => list.setFilter('view', v === 'history' ? undefined : v)}>
        <TabsList className="mb-4">
          {VIEWS.map((v) => <TabsTrigger key={v.id} value={v.id}>{v.label}</TabsTrigger>)}
        </TabsList>
      </Tabs>
      <TableToolbar
        showReset={filtered}
        onReset={() => list.setFilters({ q: undefined, category: undefined, from: undefined, to: undefined })}
        actions={
          <ExportButton
            variant="outline"
            size="sm"
            disabled={!sessions.data?.content.length}
            onClick={() =>
              downloadCsv('vehicle-movements', sessions.data?.content ?? [], [
                { header: 'Vehicle', value: (s) => s.vehicleNumber },
                { header: 'Type', value: (s) => s.vehicleType },
                { header: 'Category', value: (s) => s.category },
                { header: 'Flat', value: (s) => s.flat?.label },
                { header: 'Visitor', value: (s) => s.visitorName },
                { header: 'Entry gate', value: (s) => s.entryGate?.name },
                { header: 'Exit gate', value: (s) => s.exitGate?.name },
                { header: 'Slot', value: (s) => s.slot?.number },
                { header: 'Entry', value: (s) => s.entryAt },
                { header: 'Exit', value: (s) => s.exitAt },
                { header: 'Status', value: (s) => s.status },
                { header: 'Recorded by', value: (s) => s.recordedBy },
              ])
            }
          >
            <Download /> Export page
          </ExportButton>
        }
      >
        <SearchInput value={list.q} onChange={list.setQ} placeholder="Vehicle number…" label="Search vehicle number" />
        <FilterSelect label="Category" value={list.filters.category} onChange={(v) => list.setFilter('category', v)} options={optionsFrom(VEHICLE_CATEGORY_LABELS)} />
        <Input type="date" aria-label="Entered from" title="Entered from" className="w-full sm:w-40" value={list.filters.from ?? ''} max={list.filters.to} onChange={(e) => list.setFilter('from', e.target.value || undefined)} />
        <Input type="date" aria-label="Entered until" title="Entered until" className="w-full sm:w-40" value={list.filters.to ?? ''} min={list.filters.from} onChange={(e) => list.setFilter('to', e.target.value || undefined)} />
      </TableToolbar>
      <SessionsTable
        query={sessions}
        onPageChange={list.setPage}
        onSizeChange={list.setSize}
        filtered={filtered}
        emptyTitle={view.scope === 'ACTIVE' ? 'No vehicles inside' : view.scope === 'OVERSTAY' ? 'No overstays' : 'No movements yet'}
        emptyDescription="Entries and exits appear when guards record them in the guard app."
      />
      <p className="mt-3 text-xs text-muted-foreground">Gate filter: not supported by the backend yet (MISSING_PARKING_BACKEND_APIS MP-6); the gate is shown per row.</p>
    </>
  )
}

export function SessionDetailPage() {
  const { id = '' } = useParams()
  const { can } = useAccess()
  const session = useSession(id)
  const payments = usePayments({ sessionId: id, size: 20 }, { enabled: can('PARKING_PAYMENT_MANAGE') || can('PARKING_LOG_VIEW') })
  const cancel = useCancelSession()
  const waive = useWaiveCharge()
  const [cancelling, setCancelling] = useState(false)
  const [waiving, setWaiving] = useState(false)
  const [paying, setPaying] = useState<PaymentTarget | null>(null)

  if (session.isLoading) return <PageSkeleton />
  if (session.error || !session.data) return <ErrorState error={session.error} onRetry={() => session.refetch()} />
  const s = session.data
  const c = s.charges
  const outstanding = c?.outstanding && !isZero(c.outstanding)
  const canRecordPayment = can('PARKING_PAYMENT_RECORD')
  const canWaive = can('PARKING_PAYMENT_MANAGE')

  return (
    <>
      <PageHeader
        title={s.vehicleNumber}
        backTo="/society/parking/sessions"
        backLabel="Entry / exit log"
        meta={
          <>
            <SessionStatusBadge status={s.status} />
            {s.emergencyOverride && <Badge tone="danger"><ShieldAlert className="size-3" /> Emergency override</Badge>}
          </>
        }
        description={`${VEHICLE_CATEGORY_LABELS[s.category]} · ${VEHICLE_TYPE_LABELS[s.vehicleType]} · entered ${formatDateTime(s.entryAt)}${s.entryGate ? ` at ${s.entryGate.name}` : ''}`}
        actions={
          <>
            {canRecordPayment && outstanding && (
              <Button onClick={() => setPaying({ sessionId: s.id, vehicleNumber: s.vehicleNumber, label: 'Parking session' })}><HandCoins /> Record payment</Button>
            )}
            {canWaive && outstanding && <Button variant="outline" onClick={() => setWaiving(true)}>Waive charges</Button>}
            {s.status === 'ACTIVE' || s.status === 'OVERSTAY' ? (
              can('PARKING_ALLOCATION_MANAGE') && (
                <Button variant="outline" onClick={() => setCancelling(true)}><Ban /> Cancel wrong entry</Button>
              )
            ) : null}
          </>
        }
      />
      {s.emergencyOverride && <InlineAlert tone="danger" className="mb-4" title="Entered under emergency override">{s.overrideReason ?? 'No reason recorded.'} The entry was flagged and the society admins were notified.</InlineAlert>}
      {(s.status === 'ACTIVE' || s.status === 'OVERSTAY') && !s.exitAllowed && s.exitBlockedReason && <InlineAlert tone="warning" className="mb-4" title="Exit blocked at the gate">{s.exitBlockedReason}</InlineAlert>}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <div className="min-w-0">
              <CardTitle>Session</CardTitle>
              <CardDescription>Times and gates are recorded by the server when the guard confirms.</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <DetailList
              columns={3}
              items={[
                { label: 'Vehicle', value: s.vehicle ? <Link to={`/society/parking/vehicles/${s.vehicle.id}`} className="hover:opacity-80"><Plate number={s.vehicleNumber} /></Link> : <Plate number={s.vehicleNumber} /> },
                { label: 'Category', value: VEHICLE_CATEGORY_LABELS[s.category] },
                { label: 'Flat', value: s.flat?.label },
                { label: 'Visitor', value: s.visitorName ? (s.visitorId ? <Link className="text-primary hover:underline" to={`/society/visitors/${s.visitorId}`}>{s.visitorName}</Link> : s.visitorName) : null },
                { label: 'Slot', value: s.slot ? <SlotText slot={s.slot} /> : 'No slot' },
                { label: 'Permit', value: s.permit ? `${s.permit.permitNumber}` : null },
                { label: 'Entry', value: `${formatDateTime(s.entryAt)}${s.entryGate ? ` · ${s.entryGate.name}` : ''}` },
                { label: 'Exit', value: s.exitAt ? `${formatDateTime(s.exitAt)}${s.exitGate ? ` · ${s.exitGate.name}` : ''}` : s.status === 'CANCELLED' ? 'Cancelled' : 'Still inside' },
                { label: 'Duration', value: s.status === 'CANCELLED' ? '—' : formatDuration(s.entryAt, s.exitAt) },
                { label: 'Allowed until', value: s.validUntil ? formatDateTime(s.validUntil) : 'No limit' },
                { label: 'Recorded by', value: s.recordedBy },
                { label: 'Parking request', value: s.parkingRequestId ? <Link className="text-primary hover:underline" to={`/society/parking/requests/${s.parkingRequestId}`}>Open request</Link> : null },
              ]}
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <div className="min-w-0">
              <CardTitle>Charges</CardTitle>
              <CardDescription>{c ? 'Computed by the server with the rate the session started with.' : 'This session has no parking charges.'}</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            {c ? (
              <DetailList
                columns={1}
                items={[
                  { label: 'Rate', value: c.rate ? `${c.rate.name} (${c.rate.code})` : null },
                  { label: s.status === 'COMPLETED' ? 'Final charge' : 'Charge so far (estimate)', value: <MoneyText value={c.final ?? c.estimated} className="text-base font-semibold" /> },
                  { label: 'Paid', value: <MoneyText value={c.paid} /> },
                  { label: 'Outstanding', value: <MoneyText value={c.outstanding} className={outstanding ? 'font-semibold text-warning' : undefined} /> },
                  { label: 'Payment status', value: <ChargeStatusBadge status={c.paymentStatus} /> },
                  { label: 'Paid until', value: c.paidUntil ? `${formatDateTime(c.paidUntil)} (exit allowed until then)` : null },
                ]}
              />
            ) : (
              <p className="text-sm text-muted-foreground">Resident, visitor and society parking without a rate is free.</p>
            )}
          </CardContent>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Timeline</CardTitle>
          </CardHeader>
          <CardContent>
            <Timeline events={s.history} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Notes</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm text-muted-foreground">
            <p className="flex gap-2"><Clock className="mt-0.5 size-4 shrink-0" aria-hidden /> Refreshes every {LIVE_REFRESH_MS / 1000} seconds.</p>
            <p>Exit is recorded by the guard at the gate. When payment is required before exit, the guard collects it or the office records it here.</p>
          </CardContent>
        </Card>
      </div>

      {(can('PARKING_PAYMENT_MANAGE') || can('PARKING_LOG_VIEW')) && c && (
        <section className="mt-6" aria-label="Payments of this session">
          <h2 className="mb-3 flex items-center gap-2 text-base font-semibold text-heading"><ReceiptText className="size-4" aria-hidden /> Payments</h2>
          <PaymentsTable query={payments} onPageChange={() => undefined} emptyTitle="No payments recorded" emptyDescription="Gate and office payments of this session appear here." />
        </section>
      )}

      <ManualPaymentDialog target={paying} onOpenChange={(o) => !o && setPaying(null)} />
      <ConfirmDialog
        open={waiving}
        onOpenChange={setWaiving}
        title={`Waive the outstanding charge of ${s.vehicleNumber}?`}
        description={<>The outstanding amount <MoneyText value={c?.outstanding} className="font-semibold text-heading" /> is recorded as waived with your name and reason. It is not counted as revenue.</>}
        confirmLabel="Waive charges"
        reasonLabel="Reason"
        reasonRequired
        loading={waive.isPending}
        onConfirm={(reason) => waive.mutate({ sessionId: s.id, reason }, { onSuccess: () => { toast.success('Charges waived'); setWaiving(false) }, onError: (e) => toast.error(errorMessage(e)) })}
      />
      <ConfirmDialog
        open={cancelling}
        onOpenChange={setCancelling}
        title={`Cancel the entry of ${s.vehicleNumber}?`}
        description="Only to correct an entry recorded by mistake (for example a wrong number). The session is kept in the history as cancelled and the slot is released. This cannot be undone."
        confirmLabel="Cancel entry"
        destructive
        reasonLabel="Reason"
        reasonRequired
        loading={cancel.isPending}
        onConfirm={(reason) => cancel.mutate({ id: s.id, reason }, { onSuccess: () => { toast.success('Entry cancelled'); setCancelling(false) }, onError: (e) => toast.error(errorMessage(e)) })}
      />
    </>
  )
}
