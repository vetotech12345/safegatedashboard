import { CalendarClock, Check, Clock, ExternalLink, Inbox, ShieldAlert, UserRoundCheck, X } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/feedback/ConfirmDialog'
import { DetailList } from '@/components/feedback/DetailList'
import { StatCard } from '@/components/feedback/StatCard'
import { ErrorState, InlineAlert, NotAvailable, PageSkeleton } from '@/components/feedback/States'
import { FormField } from '@/components/forms/FormField'
import { PageHeader } from '@/components/layout/PageHeader'
import { FilterSelect, SearchInput, TableToolbar } from '@/components/tables/TableToolbar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input, Label, Textarea } from '@/components/ui/input'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useAccess } from '@/hooks/useAccess'
import { useListParams } from '@/hooks/useListParams'
import { toApiError } from '@/services/apiError'
import { optionsFrom } from '@/types/labels'
import { formatDateTime, formatRelative, localDateToIso } from '@/utils/format'
import { LiveUpdated, Plate, RequestStatusBadge, SlotText } from '../components/ParkingBits'
import { QuoteBreakdown } from '../components/PaymentDialogs'
import { SlotSelect } from '../components/Pickers'
import { RequestsTable, SessionsTable } from '../components/Tables'
import { LIVE_REFRESH_MS, useAllSlots, useApproveRequest, useAvailability, useParkingRequest, useParkingRequests, useParkingSettings, useRejectRequest, useSessions, useVisitorParkingRequests } from '../hooks'
import { PARKING_USAGE_LABELS, PERMIT_TYPE_LABELS, REQUEST_TYPE_LABELS, VEHICLE_TYPE_LABELS } from '../labels'
import { usagesForRequest } from '../rules'
import type { RequestStatus, RequestType } from '../types'

const STATUS_VIEWS: { id: string; label: string; status?: RequestStatus }[] = [
  { id: 'pending', label: 'Pending', status: 'PENDING' },
  { id: 'approved', label: 'Approved', status: 'APPROVED' },
  { id: 'rejected', label: 'Rejected', status: 'REJECTED' },
  { id: 'expired', label: 'Expired', status: 'EXPIRED' },
  { id: 'cancelled', label: 'Cancelled', status: 'CANCELLED' },
  { id: 'all', label: 'All' },
]

const RESIDENT_TYPES = optionsFrom(REQUEST_TYPE_LABELS)

// ================================================================ resident requests

export function ParkingRequestsPage() {
  const list = useListParams()
  const view = STATUS_VIEWS.find((v) => v.id === list.filters.view) ?? STATUS_VIEWS[0]
  const requests = useParkingRequests({ status: view.status, type: list.filters.type as RequestType | undefined, page: list.page, size: list.size })
  const pending = useParkingRequests({ status: 'PENDING', size: 1 })
  return (
    <>
      <PageHeader
        title="Parking requests"
        description={
          <>
            Additional slots, temporary permits and paid monthly permits requested by residents in the app (visitor parking is included unless you filter by type).{' '}
            <LiveUpdated updatedAt={requests.dataUpdatedAt} intervalSeconds={(LIVE_REFRESH_MS * 2) / 1000} fetching={requests.isFetching} />
          </>
        }
      />
      <Tabs value={view.id} onValueChange={(v) => list.setFilter('view', v === 'pending' ? undefined : v)}>
        <TabsList className="mb-4">
          {STATUS_VIEWS.map((v) => (
            <TabsTrigger key={v.id} value={v.id}>
              {v.label}
              {v.id === 'pending' && (pending.data?.totalElements ?? 0) > 0 && <Badge tone="warning">{pending.data?.totalElements}</Badge>}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      <TableToolbar showReset={!!list.filters.type} onReset={() => list.setFilter('type', undefined)}>
        <FilterSelect label="Type" value={list.filters.type} onChange={(v) => list.setFilter('type', v)} options={RESIDENT_TYPES} />
      </TableToolbar>
      <RequestsTable
        query={requests}
        onPageChange={list.setPage}
        onSizeChange={list.setSize}
        filtered={!!list.filters.type}
        emptyTitle={view.status === 'PENDING' ? 'No requests waiting' : 'No requests here'}
        emptyDescription="Residents request slots and permits in the mobile app; each request appears here for a decision."
      />
    </>
  )
}

// ================================================================ request detail + decision

export function ParkingRequestDetailPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const { can } = useAccess()
  const request = useParkingRequest(id)
  const approve = useApproveRequest()
  const reject = useRejectRequest()
  const r = request.data
  const pendingDecision = r?.status === 'PENDING' && can('PARKING_ALLOCATION_MANAGE')
  const needsSlot = r ? r.type !== 'TEMPORARY_PERMIT' : false
  const usages = r ? usagesForRequest(r) : undefined
  const slots = useAllSlots({}, { enabled: !!pendingDecision && needsSlot, fresh: true })
  const windowFrom = r?.visitor?.expectedArrival ?? r?.validFrom ?? undefined
  const windowUntil = r?.visitor?.expectedDeparture ?? r?.validUntil ?? undefined
  // "Is the window still ahead?" is judged at the time the request was loaded, so render stays pure.
  const loadedAt = request.dataUpdatedAt
  const availability = useAvailability(
    { usage: usages?.[0], vehicleType: r?.vehicleType ?? undefined, from: windowFrom && Date.parse(windowFrom) > loadedAt ? windowFrom : undefined, until: windowUntil && Date.parse(windowUntil) > loadedAt ? windowUntil : undefined },
    !!pendingDecision && needsSlot,
  )
  const [slotMode, setSlotMode] = useState<'auto' | 'choose'>('auto')
  const [slotId, setSlotId] = useState('')
  const [remarks, setRemarks] = useState('')
  const [rejecting, setRejecting] = useState(false)
  const [decisionError, setDecisionError] = useState<string | null>(null)

  if (request.isLoading) return <PageSkeleton />
  if (request.error || !r) return <ErrorState error={request.error} onRetry={() => request.refetch()} />
  const visitor = r.type === 'VISITOR_SLOT'
  const backTo = visitor ? '/society/parking/visitor-parking' : '/society/parking/requests'

  const doApprove = () => {
    setDecisionError(null)
    approve.mutate(
      { id: r.id, body: { slotId: slotMode === 'choose' && slotId ? slotId : null, remarks: remarks.trim() || null } },
      {
        onSuccess: (res) => toast.success(`Request ${res.referenceNumber} approved`, { description: res.assignedSlot ? `Slot ${res.assignedSlot.number}${res.permit ? ` · permit ${res.permit.permitNumber}` : ''}` : res.permit ? `Permit ${res.permit.permitNumber}` : undefined }),
        onError: (e) => {
          const apiError = toApiError(e)
          setDecisionError(apiError.message)
          if (apiError.kind === 'conflict') setSlotId('')
        },
      },
    )
  }

  return (
    <>
      <PageHeader
        title={visitor ? `Visitor parking · ${r.visitor?.name ?? 'Visitor'}` : REQUEST_TYPE_LABELS[r.type]}
        backTo={backTo}
        backLabel={visitor ? 'Visitor parking' : 'Parking requests'}
        meta={
          <>
            <RequestStatusBadge status={r.status} />
            {r.autoApproved && <Badge tone="accent">Auto-approved</Badge>}
          </>
        }
        description={`${r.referenceNumber} · requested ${formatRelative(r.createdAt)}${r.requestedBy ? ` by ${r.requestedBy}` : ''} · flat ${r.flat?.label ?? '—'}`}
      />
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>Request</CardTitle>
            </CardHeader>
            <CardContent>
              <DetailList
                columns={2}
                items={[
                  { label: 'Type', value: REQUEST_TYPE_LABELS[r.type] },
                  { label: 'Flat', value: r.flat?.label },
                  { label: 'Vehicle', value: r.vehicle ? <Link to={`/society/parking/vehicles/${r.vehicle.id}`} className="hover:opacity-80"><Plate number={r.vehicle.registrationNumber} /></Link> : <Plate number={r.vehicleNumber} /> },
                  { label: 'Vehicle type', value: r.vehicleType ? VEHICLE_TYPE_LABELS[r.vehicleType] : null },
                  { label: visitor ? 'Expected arrival' : 'From', value: formatDateTime(windowFrom) },
                  { label: visitor ? 'Expected departure' : 'Until', value: windowUntil ? formatDateTime(windowUntil) : 'No end date' },
                  { label: 'Preferred area', value: r.preferredArea?.name },
                  { label: 'Rate', value: r.rate ? `${r.rate.name} (${r.rate.code})` : null },
                  { label: 'Reason', value: r.reason, full: true },
                ]}
              />
            </CardContent>
          </Card>
          {r.visitor && (
            <Card>
              <CardHeader>
                <div className="min-w-0">
                  <CardTitle>Visitor</CardTitle>
                  <CardDescription>Entered by the resident; the guard verifies the visitor at the gate.</CardDescription>
                </div>
              </CardHeader>
              <CardContent>
                <DetailList
                  columns={2}
                  items={[
                    { label: 'Name', value: r.visitor.name },
                    { label: 'Purpose', value: r.visitor.purpose },
                    { label: 'Mobile', value: r.visitor.mobile ? `${r.visitor.mobile.slice(0, 2)}•••••${r.visitor.mobile.slice(-3)}` : null },
                    { label: 'Visitor record', value: r.visitor.visitorId ? <Link className="inline-flex items-center gap-1 text-primary hover:underline" to={`/society/visitors/${r.visitor.visitorId}`}>Open <ExternalLink className="size-3" /></Link> : 'Not linked' },
                  ]}
                />
              </CardContent>
            </Card>
          )}
          {r.quote && (
            <Card>
              <CardHeader>
                <div className="min-w-0">
                  <CardTitle>Permit fee</CardTitle>
                  <CardDescription>The server's charge for this paid permit. Approval creates a pending payment; the permit activates once it is confirmed.</CardDescription>
                </div>
              </CardHeader>
              <CardContent>
                <QuoteBreakdown quote={r.quote} totalLabel="Permit fee" />
              </CardContent>
            </Card>
          )}
        </div>

        <div className="space-y-4">
          {pendingDecision ? (
            <Card>
              <CardHeader>
                <div className="min-w-0">
                  <CardTitle>Decision</CardTitle>
                  <CardDescription>The resident is notified either way.</CardDescription>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                {decisionError && <InlineAlert tone="danger" title="The server refused the decision">{decisionError}{approve.isError ? ' Availability has been refreshed.' : ''}</InlineAlert>}
                {needsSlot ? (
                  <>
                    {availability.data && (
                      <p className="rounded-lg bg-surface-muted px-3 py-2 text-sm">
                        <span className="font-semibold text-heading">{availability.data.availableSlots}</span> of {availability.data.totalSlots} {PARKING_USAGE_LABELS[availability.data.usage].toLowerCase()} slots free for this period
                        {availability.data.paidAlternativeAvailable ? ' · paid bays also free' : ''}.
                      </p>
                    )}
                    <fieldset className="space-y-2">
                      <legend className="text-sm font-medium text-heading">Slot</legend>
                      <div className="flex items-center gap-2">
                        <input type="radio" id="slot-auto" name="slot-mode" checked={slotMode === 'auto'} onChange={() => setSlotMode('auto')} className="size-4 accent-[var(--primary)]" />
                        <Label htmlFor="slot-auto" className="font-normal">Let the server pick a free slot{r.preferredArea ? ` (prefers ${r.preferredArea.name})` : ''}</Label>
                      </div>
                      <div className="flex items-center gap-2">
                        <input type="radio" id="slot-choose" name="slot-mode" checked={slotMode === 'choose'} onChange={() => setSlotMode('choose')} className="size-4 accent-[var(--primary)]" />
                        <Label htmlFor="slot-choose" className="font-normal">Choose a slot</Label>
                      </div>
                    </fieldset>
                    {slotMode === 'choose' && (
                      <FormField label="Slot" hint={usages ? `Suitable: ${usages.map((u) => PARKING_USAGE_LABELS[u]).join(', ')}. Free right now; the server re-checks the period.` : undefined}>
                        {(control) => <SlotSelect {...control} slots={slots.data?.slots} loading={slots.isFetching && !slots.data} value={slotId} onChange={setSlotId} usages={usages} vehicleType={r.vehicleType} />}
                      </FormField>
                    )}
                    {r.type === 'PAID_PERMIT' && <p className="text-xs text-muted-foreground">If no paid slot is free, the paid permit is approved without a slot.</p>}
                  </>
                ) : (
                  <p className="text-sm text-muted-foreground">A temporary permit lets the vehicle in for the period; it does not reserve a slot.</p>
                )}
                <FormField label="Remarks" optional hint="Shown to the resident. Required when rejecting.">
                  <Textarea value={remarks} onChange={(e) => setRemarks(e.target.value)} rows={2} maxLength={300} />
                </FormField>
                <div className="flex flex-wrap gap-2">
                  <Button variant="success" onClick={doApprove} loading={approve.isPending} disabled={reject.isPending || (slotMode === 'choose' && needsSlot && !slotId)}>
                    <Check /> Approve
                  </Button>
                  <Button variant="outline" onClick={() => setRejecting(true)} disabled={approve.isPending}>
                    <X className="text-danger" /> Reject
                  </Button>
                </div>
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardHeader>
                <CardTitle>Outcome</CardTitle>
              </CardHeader>
              <CardContent>
                <DetailList
                  columns={1}
                  items={[
                    { label: 'Status', value: <RequestStatusBadge status={r.status} /> },
                    { label: 'Decided', value: r.decidedAt ? `${formatDateTime(r.decidedAt)}${r.decidedBy ? ` · ${r.decidedBy}` : ''}` : r.status === 'PENDING' ? 'Waiting for the office' : '—' },
                    { label: 'Remarks', value: r.decisionRemarks },
                    { label: 'Assigned slot', value: r.assignedSlot ? <SlotText slot={r.assignedSlot} /> : null },
                    { label: 'Permit', value: r.permit ? <span>{r.permit.permitNumber} · {PERMIT_TYPE_LABELS[r.permit.type]}</span> : null },
                  ]}
                />
                {r.type === 'PAID_PERMIT' && r.permit && (
                  <Button variant="outline" size="sm" className="mt-4" asChild>
                    <Link to={`/society/parking/payments?permitId=${r.permit.id}&view=all`}>Permit payments</Link>
                  </Button>
                )}
                {visitor && r.status === 'APPROVED' && (
                  <Button variant="outline" size="sm" className="mt-4" asChild>
                    <Link to={`/society/parking/sessions?view=history&q=${encodeURIComponent(r.vehicleNumber ?? '')}`}>Gate entries of this vehicle</Link>
                  </Button>
                )}
              </CardContent>
            </Card>
          )}
          <InlineAlert tone="info">Approving reserves the slot for the period. The vehicle still has to be verified by the guard at the gate.</InlineAlert>
        </div>
      </div>
      <ConfirmDialog
        open={rejecting}
        onOpenChange={setRejecting}
        title={`Reject ${r.referenceNumber}?`}
        description="The resident sees your remarks in the app."
        confirmLabel="Reject request"
        destructive
        reasonLabel="Remarks"
        reasonRequired
        loading={reject.isPending}
        onConfirm={(reason) =>
          reject.mutate(
            { id: r.id, remarks: reason },
            { onSuccess: () => { toast.success('Request rejected'); setRejecting(false); navigate(backTo) }, onError: (e) => { setRejecting(false); setDecisionError(toApiError(e).message) } },
          )
        }
      />
    </>
  )
}

// ================================================================ visitor parking

const VISITOR_VIEWS: { id: string; label: string; status?: RequestStatus; sessions?: 'ACTIVE' | 'OVERSTAY' | 'HISTORY' }[] = [
  { id: 'pending', label: 'Pending approval', status: 'PENDING' },
  { id: 'approved', label: 'Approved', status: 'APPROVED' },
  { id: 'inside', label: 'Parked now', sessions: 'ACTIVE' },
  { id: 'overstay', label: 'Overstay', sessions: 'OVERSTAY' },
  { id: 'expired', label: 'Expired', status: 'EXPIRED' },
  { id: 'rejected', label: 'Rejected', status: 'REJECTED' },
  { id: 'history', label: 'Parking history', sessions: 'HISTORY' },
]

export function VisitorParkingPage() {
  const list = useListParams()
  const settings = useParkingSettings()
  const view = VISITOR_VIEWS.find((v) => v.id === list.filters.view) ?? VISITOR_VIEWS[0]
  const requests = useVisitorParkingRequests({ status: view.status, page: list.page, size: list.size }, { enabled: !view.sessions })
  const sessions = useSessions(
    {
      scope: view.sessions,
      category: 'VISITOR',
      q: view.sessions === 'HISTORY' ? list.q || undefined : undefined,
      from: view.sessions === 'HISTORY' && list.filters.from ? localDateToIso(list.filters.from) : undefined,
      page: list.page,
      size: list.size,
    },
    { enabled: !!view.sessions, live: view.sessions !== 'HISTORY' },
  )
  const pendingCount = useVisitorParkingRequests({ status: 'PENDING', size: 1 })
  const approvedCount = useVisitorParkingRequests({ status: 'APPROVED', size: 1 })
  const insideCount = useSessions({ scope: 'ACTIVE', category: 'VISITOR', size: 1 }, { live: true })
  const overstayCount = useSessions({ scope: 'OVERSTAY', category: 'VISITOR', size: 1 }, { live: true })
  const s = settings.data

  return (
    <>
      <PageHeader
        title="Visitor parking"
        description={
          <>
            Residents book visitor parking in the app; the guard records the entry. {s && (s.visitorParkingEnabled ? `Up to ${s.maxVisitorParkingHours} h per visit · ${s.visitorParkingAutoApprove ? 'auto-approved when a slot is free' : 'office approval required'}.` : 'Visitor parking is switched off in the parking settings.')}{' '}
            <LiveUpdated updatedAt={view.sessions ? sessions.dataUpdatedAt : requests.dataUpdatedAt} intervalSeconds={view.sessions ? LIVE_REFRESH_MS / 1000 : (LIVE_REFRESH_MS * 2) / 1000} fetching={view.sessions ? sessions.isFetching : requests.isFetching} />
          </>
        }
      />
      {s && !s.visitorParkingEnabled && <InlineAlert tone="warning" className="mb-4">Visitor parking is disabled; residents cannot book it. <Link className="font-medium underline" to="/society/parking/settings">Open parking settings</Link></InlineAlert>}
      <section aria-label="Visitor parking statistics" className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard label="Waiting for approval" value={pendingCount.data?.totalElements} icon={Inbox} tone="warning" loading={pendingCount.isLoading} />
        <StatCard label="Approved bookings" value={approvedCount.data?.totalElements} icon={CalendarClock} tone="accent" loading={approvedCount.isLoading} hint="Upcoming and used" />
        <StatCard label="Visitor vehicles inside" value={insideCount.data?.totalElements} icon={UserRoundCheck} tone="primary" loading={insideCount.isLoading} />
        <StatCard label="Overstaying" value={overstayCount.data?.totalElements} icon={ShieldAlert} tone="danger" loading={overstayCount.isLoading} hint="Past the booked time" />
      </section>
      <Tabs value={view.id} onValueChange={(v) => list.setFilters({ view: v === 'pending' ? undefined : v, q: undefined, from: undefined })}>
        <TabsList className="mb-4">
          {VISITOR_VIEWS.map((v) => (
            <TabsTrigger key={v.id} value={v.id}>
              {v.label}
              {v.id === 'pending' && (pendingCount.data?.totalElements ?? 0) > 0 && <Badge tone="warning">{pendingCount.data?.totalElements}</Badge>}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      {view.sessions === 'HISTORY' && (
        <TableToolbar showReset={!!(list.q || list.filters.from)} onReset={() => list.setFilters({ q: undefined, from: undefined })}>
          <SearchInput value={list.q} onChange={list.setQ} placeholder="Vehicle number…" label="Search vehicle number" />
          <Input type="date" aria-label="Entered on or after" className="w-full sm:w-44" value={list.filters.from ?? ''} onChange={(e) => list.setFilter('from', e.target.value || undefined)} />
        </TableToolbar>
      )}
      {!view.sessions && view.id === 'pending' && <NotAvailable title="Date and vehicle filters" className="mb-4">The backend filters visitor parking requests by status only (MISSING_PARKING_BACKEND_APIS MP-5). Use Parking history to search entries by vehicle number and date.</NotAvailable>}
      {view.sessions ? (
        <SessionsTable query={sessions} variant="visitor" onPageChange={list.setPage} onSizeChange={list.setSize} filtered={!!(list.q || list.filters.from)} emptyTitle={view.sessions === 'OVERSTAY' ? 'No overstaying visitors' : view.sessions === 'ACTIVE' ? 'No visitor vehicles parked' : 'No visitor parking yet'} caption="Visitor parking sessions" />
      ) : (
        <RequestsTable query={requests} visitor onPageChange={list.setPage} onSizeChange={list.setSize} emptyTitle={view.status === 'PENDING' ? 'No bookings waiting' : 'Nothing here'} emptyDescription="Bookings made by residents in the app appear here." />
      )}
      <p className="mt-3 flex items-center gap-1.5 text-xs text-muted-foreground">
        <Clock className="size-3.5" aria-hidden /> Unused bookings expire automatically after their window (server job). The guard records entry and exit; the office cannot.
      </p>
    </>
  )
}
