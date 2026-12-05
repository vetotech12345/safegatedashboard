import { Check, HandCoins, IndianRupee, Printer, ReceiptText, Search, Undo2, X } from 'lucide-react'
import { useCallback, useState } from 'react'
import { Link, useParams } from 'react-router'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/feedback/ConfirmDialog'
import { DetailList } from '@/components/feedback/DetailList'
import { ErrorState, InlineAlert, NotAvailable, PageSkeleton } from '@/components/feedback/States'
import { Timeline } from '@/components/feedback/Timeline'
import { PageHeader } from '@/components/layout/PageHeader'
import { FilterSelect, TableToolbar } from '@/components/tables/TableToolbar'
import { Badge } from '@/components/ui/badge'
import { ExportButton } from '@/components/tables/ExportButton'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useSociety } from '@/features/societies/hooks'
import { useAccess } from '@/hooks/useAccess'
import { useDebounce } from '@/hooks/useDebounce'
import { useListParams } from '@/hooks/useListParams'
import { errorMessage } from '@/services/apiError'
import { optionsFrom } from '@/types/labels'
import { downloadCsv } from '@/utils/csv'
import { formatDateTime, formatDuration } from '@/utils/format'
import { ChargeStatusBadge, MoneyStatCard, MoneyText, PaymentStatusBadge, Plate, SessionStatusBadge } from '../components/ParkingBits'
import { ConfirmPaymentDialog, ManualPaymentDialog, type PaymentTarget } from '../components/PaymentDialogs'
import { ReceiptDocument } from '../components/ReceiptDocument'
import { PaymentsTable } from '../components/Tables'
import { useFailPayment, useParkingOverview, usePayment, usePayments, useReceipt, useRefundPayment, useSession, useSessions } from '../hooks'
import { PAYMENT_EVENT_LABELS, PAYMENT_METHOD_LABELS, PAYMENT_PURPOSE_LABELS, VEHICLE_CATEGORY_LABELS } from '../labels'
import { formatMoney, isZero } from '../money'
import { localDateRangeToInstants } from '../time'
import type { ParkingSession, Payment, PaymentPurpose, PaymentStatus } from '../types'

const VIEWS: { id: string; label: string; status?: PaymentStatus }[] = [
  { id: 'all', label: 'All payments' },
  { id: 'pending', label: 'Pending', status: 'PENDING' },
  { id: 'paid', label: 'Confirmed', status: 'PAID' },
  { id: 'failed', label: 'Failed', status: 'FAILED' },
  { id: 'refunded', label: 'Refunded', status: 'REFUNDED' },
  { id: 'waived', label: 'Waived', status: 'WAIVED' },
]

/** Fail / refund with a required reason (the backend keeps the actor and the reason in the payment history). */
function usePaymentActions() {
  const fail = useFailPayment()
  const refund = useRefundPayment()
  const [confirming, setConfirming] = useState<Payment | null>(null)
  const [action, setAction] = useState<{ kind: 'fail' | 'refund'; payment: Payment } | null>(null)
  const dialogs = (
    <>
      <ConfirmPaymentDialog payment={confirming} onOpenChange={(o) => !o && setConfirming(null)} />
      <ConfirmDialog
        open={!!action}
        onOpenChange={(o) => !o && setAction(null)}
        title={action?.kind === 'refund' ? `Refund ${action ? formatMoney(action.payment.amount) : ''}?` : 'Mark this payment as failed?'}
        description={
          action?.kind === 'refund'
            ? 'Records that the money was returned. The amount is deducted from the revenue and the charge becomes outstanding again.'
            : 'The pending payment did not arrive (e.g. a bounced transfer). The charge stays outstanding.'
        }
        confirmLabel={action?.kind === 'refund' ? 'Refund payment' : 'Mark as failed'}
        destructive
        reasonLabel="Reason"
        reasonRequired
        loading={fail.isPending || refund.isPending}
        onConfirm={(reason) => {
          if (!action) return
          const opts = { onSuccess: () => { toast.success(action.kind === 'refund' ? 'Payment refunded' : 'Payment marked as failed'); setAction(null) }, onError: (e: unknown) => toast.error(errorMessage(e)) }
          if (action.kind === 'refund') refund.mutate({ id: action.payment.id, reason }, opts)
          else fail.mutate({ id: action.payment.id, reason }, opts)
        }}
      />
    </>
  )
  return { confirm: setConfirming, fail: (payment: Payment) => setAction({ kind: 'fail', payment }), refund: (payment: Payment) => setAction({ kind: 'refund', payment }), dialogs }
}

/** Finds a session with charges outstanding by vehicle number, to record an office payment for it. */
function FindSessionDialog({ open, onOpenChange, onPick }: { open: boolean; onOpenChange: (o: boolean) => void; onPick: (s: ParkingSession) => void }) {
  const [q, setQ] = useState('')
  const term = useDebounce(q.trim(), 300)
  const sessions = useSessions({ q: term || undefined, paid: true, scope: 'HISTORY', size: 20 }, { enabled: open && term.length >= 2 })
  const due = (sessions.data?.content ?? []).filter((s) => s.charges?.outstanding && !isZero(s.charges.outstanding))
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) setQ(''); onOpenChange(o) }}>
      <DialogContent title="Record office payment" description="Find the paid parking session by vehicle number. Only sessions with charges outstanding are listed." size="md">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Vehicle number, e.g. MH12" className="pl-8" aria-label="Vehicle number" />
        </div>
        <ul className="mt-3 divide-y divide-border rounded-lg border border-border">
          {term.length < 2 && <li className="px-3 py-3 text-sm text-muted-foreground">Type at least 2 characters.</li>}
          {term.length >= 2 && sessions.isLoading && <li className="px-3 py-3 text-sm text-muted-foreground">Searching…</li>}
          {term.length >= 2 && sessions.data && !due.length && <li className="px-3 py-3 text-sm text-muted-foreground">No paid session with charges outstanding matches.</li>}
          {due.map((s) => (
            <li key={s.id}>
              <button type="button" className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left hover:bg-surface-muted" onClick={() => { onPick(s); onOpenChange(false); setQ('') }}>
                <span className="min-w-0">
                  <Plate number={s.vehicleNumber} />
                  <span className="mt-1 block text-xs text-muted-foreground">
                    In {formatDateTime(s.entryAt)} · {s.exitAt ? `out ${formatDateTime(s.exitAt)}` : `inside ${formatDuration(s.entryAt)}`}
                  </span>
                </span>
                <span className="flex flex-col items-end gap-1">
                  <MoneyText value={s.charges?.outstanding} className="font-semibold text-heading" />
                  <SessionStatusBadge status={s.status} />
                </span>
              </button>
            </li>
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  )
}

export function PaymentsPage() {
  const list = useListParams()
  const { can } = useAccess()
  const canRecord = can('PARKING_PAYMENT_RECORD')
  const canRefund = can('PARKING_PAYMENT_MANAGE')
  const overview = useParkingOverview()
  const view = VIEWS.find((v) => v.id === list.filters.view) ?? VIEWS[0]
  const range = list.filters.from ? localDateRangeToInstants(list.filters.from, list.filters.to ?? list.filters.from) : null
  const payments = usePayments({
    status: view.status,
    purpose: list.filters.purpose as PaymentPurpose | undefined,
    sessionId: list.filters.sessionId,
    permitId: list.filters.permitId,
    from: range?.from,
    to: range?.to,
    page: list.page,
    size: list.size,
  })
  const actions = usePaymentActions()
  const [finding, setFinding] = useState(false)
  const [paying, setPaying] = useState<PaymentTarget | null>(null)
  const o = overview.data
  const filtered = !!(list.filters.purpose || list.filters.from || list.filters.sessionId || list.filters.permitId)
  const { confirm: openConfirm, fail: openFail, refund: openRefund } = actions
  const rowActions = useCallback(
    (p: Payment) => (
      <div className="flex justify-end gap-1.5">
        {canRecord && p.status === 'PENDING' && (
          <>
            <Button size="sm" variant="outline" onClick={() => openConfirm(p)}><Check className="text-success" /> Confirm</Button>
            <Button size="sm" variant="ghost" onClick={() => openFail(p)} aria-label="Mark as failed"><X className="text-danger" /></Button>
          </>
        )}
        {p.status === 'PAID' && (
          <Button size="sm" variant="ghost" asChild>
            <Link to={`/society/parking/receipts/${p.id}`}><ReceiptText /> Receipt</Link>
          </Button>
        )}
        {canRefund && p.status === 'PAID' && <Button size="sm" variant="ghost" onClick={() => openRefund(p)} aria-label="Refund"><Undo2 /></Button>}
      </div>
    ),
    [canRecord, canRefund, openConfirm, openFail, openRefund],
  )

  return (
    <>
      <PageHeader
        title="Payments & receipts"
        description="Gate and office payments of parking sessions and monthly permits. Amounts and receipts come from the server; online payments are not available."
        actions={canRecord && <Button onClick={() => setFinding(true)}><HandCoins /> Record office payment</Button>}
      />
      <section aria-label="Payment summary" className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
        <MoneyStatCard label="Confirmed today" value={o?.revenueToday} icon={IndianRupee} loading={overview.isLoading} />
        <MoneyStatCard label="Confirmed this month" value={o?.revenueThisMonth} icon={IndianRupee} loading={overview.isLoading} hint="Pending, failed and waived amounts are not revenue" />
        <MoneyStatCard label="Pending confirmation" value={o?.pendingAmount} icon={HandCoins} tone="warning" loading={overview.isLoading} to="/society/parking/payments?view=pending" hint={o ? `${o.pendingPayments} payment${o.pendingPayments === 1 ? '' : 's'}` : undefined} />
      </section>
      <Tabs value={view.id} onValueChange={(v) => list.setFilter('view', v === 'all' ? undefined : v)}>
        <TabsList className="mb-4">
          {VIEWS.map((v) => (
            <TabsTrigger key={v.id} value={v.id}>
              {v.label}
              {v.id === 'pending' && (o?.pendingPayments ?? 0) > 0 && <Badge tone="warning">{o?.pendingPayments}</Badge>}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      <TableToolbar
        showReset={filtered}
        onReset={() => list.setFilters({ purpose: undefined, from: undefined, to: undefined, sessionId: undefined, permitId: undefined })}
        actions={
          <ExportButton
            variant="outline"
            size="sm"
            disabled={!payments.data?.content.length}
            onClick={() =>
              downloadCsv('parking-payments', payments.data?.content ?? [], [
                { header: 'Payment', value: (p) => p.id },
                { header: 'Vehicle', value: (p) => p.vehicleNumber },
                { header: 'Purpose', value: (p) => p.purpose },
                { header: 'Amount', value: (p) => p.amount.amount },
                { header: 'Currency', value: (p) => p.amount.currency },
                { header: 'Method', value: (p) => p.method },
                { header: 'Status', value: (p) => p.status },
                { header: 'Reference', value: (p) => p.reference },
                { header: 'Created', value: (p) => p.createdAt },
                { header: 'Paid', value: (p) => p.paidAt },
                { header: 'Recorded by', value: (p) => p.recordedBy },
                { header: 'Confirmed by', value: (p) => p.confirmedBy },
              ])
            }
          >
            Export page
          </ExportButton>
        }
      >
        <FilterSelect label="Purpose" value={list.filters.purpose} onChange={(v) => list.setFilter('purpose', v)} options={optionsFrom(PAYMENT_PURPOSE_LABELS)} />
        <Input type="date" aria-label="Recorded from" title="Recorded from" className="w-full sm:w-40" value={list.filters.from ?? ''} max={list.filters.to} onChange={(e) => list.setFilter('from', e.target.value || undefined)} />
        <Input type="date" aria-label="Recorded until" title="Recorded until" className="w-full sm:w-40" value={list.filters.to ?? ''} min={list.filters.from} onChange={(e) => list.setFilter('to', e.target.value || undefined)} />
        {(list.filters.sessionId || list.filters.permitId) && (
          <Badge tone="primary" className="h-8 gap-2 px-3">
            {list.filters.sessionId ? 'One session' : 'One permit'}
            <button type="button" aria-label="Show all payments" onClick={() => list.setFilters({ sessionId: undefined, permitId: undefined })}><X className="size-3.5" /></button>
          </Badge>
        )}
      </TableToolbar>
      <PaymentsTable query={payments} onPageChange={list.setPage} onSizeChange={list.setSize} actions={rowActions} filtered={filtered} emptyTitle={view.status === 'PENDING' ? 'No pending payments' : 'No payments yet'} emptyDescription="Payments recorded at the gate or by the office appear here." />
      <p className="mt-3 text-xs text-muted-foreground">Search by vehicle number and payment-method filters are not supported by the backend yet (MISSING_PARKING_BACKEND_APIS MP-12).</p>
      <FindSessionDialog open={finding} onOpenChange={setFinding} onPick={(s) => setPaying({ sessionId: s.id, vehicleNumber: s.vehicleNumber, label: `${VEHICLE_CATEGORY_LABELS[s.category]} parking session` })} />
      <ManualPaymentDialog target={paying} onOpenChange={(o) => !o && setPaying(null)} />
      {actions.dialogs}
    </>
  )
}

export function PaymentDetailPage() {
  const { id = '' } = useParams()
  const { can } = useAccess()
  const payment = usePayment(id)
  const session = useSession(payment.data?.sessionId ?? undefined)
  const actions = usePaymentActions()
  if (payment.isLoading) return <PageSkeleton />
  if (payment.error || !payment.data) return <ErrorState error={payment.error} onRetry={() => payment.refetch()} />
  const p = payment.data
  const canRecord = can('PARKING_PAYMENT_RECORD')
  const canRefund = can('PARKING_PAYMENT_MANAGE')
  const events = p.history.map((e) => ({
    title: PAYMENT_EVENT_LABELS[e.type] ?? e.type,
    at: e.at,
    actor: e.actor,
    status: e.status,
    description: [e.amount ? formatMoney(e.amount) : null, e.method ? PAYMENT_METHOD_LABELS[e.method] : null, e.reference, e.reason].filter(Boolean).join(' · ') || null,
  }))

  return (
    <>
      <PageHeader
        title={formatMoney(p.amount)}
        backTo="/society/parking/payments"
        backLabel="Payments"
        meta={<PaymentStatusBadge status={p.status} />}
        description={`${PAYMENT_PURPOSE_LABELS[p.purpose]} · ${p.vehicleNumber ?? ''} · recorded ${formatDateTime(p.createdAt)}${p.recordedBy ? ` by ${p.recordedBy}` : ''}`}
        actions={
          <>
            {canRecord && p.status === 'PENDING' && (
              <>
                <Button variant="success" onClick={() => actions.confirm(p)}><Check /> Confirm payment</Button>
                <Button variant="outline" onClick={() => actions.fail(p)}><X /> Mark failed</Button>
              </>
            )}
            {canRefund && p.status === 'PAID' && <Button variant="outline" onClick={() => actions.refund(p)}><Undo2 /> Refund</Button>}
            {p.receipt && <Button asChild><Link to={`/society/parking/receipts/${p.receipt.id}`}><Printer /> Receipt</Link></Button>}
          </>
        }
      />
      {p.status === 'PENDING' && <InlineAlert tone="warning" className="mb-4">Not confirmed yet — not counted as revenue and no receipt is issued until it is confirmed.</InlineAlert>}
      {p.statusReason && <InlineAlert tone={p.status === 'WAIVED' ? 'info' : 'danger'} className="mb-4" title={p.status === 'WAIVED' ? 'Waived' : p.status === 'REFUNDED' ? 'Refunded' : 'Reason'}>{p.statusReason}</InlineAlert>}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader><CardTitle>Payment</CardTitle></CardHeader>
          <CardContent>
            <DetailList
              columns={3}
              items={[
                { label: 'Amount', value: <MoneyText value={p.amount} className="font-semibold" /> },
                { label: 'Method', value: p.method ? PAYMENT_METHOD_LABELS[p.method] : '—' },
                { label: 'Status', value: <PaymentStatusBadge status={p.status} /> },
                { label: 'Vehicle', value: <Plate number={p.vehicleNumber} /> },
                { label: 'For', value: p.sessionId ? <Link className="text-primary hover:underline" to={`/society/parking/sessions/${p.sessionId}`}>Parking session</Link> : p.permitId ? <Link className="text-primary hover:underline" to="/society/parking/permits?type=PAID_MONTHLY">Monthly permit</Link> : '—' },
                { label: 'Reference', value: p.reference },
                { label: 'Recorded', value: `${formatDateTime(p.createdAt)}${p.recordedBy ? ` · ${p.recordedBy}` : ''}` },
                { label: 'Confirmed', value: p.paidAt ? `${formatDateTime(p.paidAt)}${p.confirmedBy ? ` · ${p.confirmedBy}` : ''}` : 'Not yet' },
                { label: 'Receipt', value: p.receipt?.receiptNumber },
                { label: 'Description', value: p.description, full: true },
              ]}
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>History</CardTitle></CardHeader>
          <CardContent><Timeline events={events} emptyText="No events." /></CardContent>
        </Card>
        {session.data && (
          <Card className="lg:col-span-3">
            <CardHeader><CardTitle>Parking session</CardTitle></CardHeader>
            <CardContent>
              <DetailList
                columns={3}
                items={[
                  { label: 'Entry', value: formatDateTime(session.data.entryAt) },
                  { label: 'Exit', value: session.data.exitAt ? formatDateTime(session.data.exitAt) : 'Still inside' },
                  { label: 'Duration', value: formatDuration(session.data.entryAt, session.data.exitAt) },
                  { label: 'Rate', value: session.data.charges?.rate?.name },
                  { label: 'Charge', value: <MoneyText value={session.data.charges?.final ?? session.data.charges?.estimated} /> },
                  { label: 'Charge status', value: <ChargeStatusBadge status={session.data.charges?.paymentStatus} /> },
                ]}
              />
            </CardContent>
          </Card>
        )}
      </div>
      {actions.dialogs}
    </>
  )
}

export function ReceiptPage() {
  const { id = '' } = useParams()
  const { societyId } = useAccess()
  const receipt = useReceipt(id)
  const payment = usePayment(receipt.data?.paymentId)
  const session = useSession(payment.data?.sessionId ?? undefined)
  const society = useSociety(societyId)
  if (receipt.isLoading) return <PageSkeleton />
  if (receipt.error || !receipt.data) return <ErrorState error={receipt.error} onRetry={() => receipt.refetch()} />
  const r = receipt.data
  return (
    <>
      <PageHeader
        title={`Receipt ${r.receiptNumber}`}
        backTo={`/society/parking/payments/${r.paymentId}`}
        backLabel="Payment"
        actions={<Button onClick={() => window.print()}><Printer /> Print / save as PDF</Button>}
        className="no-print"
      />
      <ReceiptDocument receipt={r} payment={payment.data} session={session.data} society={society.data} />
      <NotAvailable title="Receipt file" className="no-print mx-auto mt-4 max-w-xl">The backend returns receipts as data, not as a PDF file (MISSING_PARKING_BACKEND_APIS MP-9). Use Print / save as PDF to keep a copy.</NotAvailable>
    </>
  )
}
