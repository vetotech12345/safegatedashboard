import { ShieldAlert } from 'lucide-react'
import { useMemo, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { columnHelper, type Columns } from '@/components/tables/columns'
import { DataTable } from '@/components/tables/DataTable'
import { Badge } from '@/components/ui/badge'
import type { Page } from '@/types/api'
import { formatDateTime, formatDuration, formatRelative } from '@/utils/format'
import { PAYMENT_METHOD_LABELS, PAYMENT_PURPOSE_LABELS, REQUEST_TYPE_LABELS, VEHICLE_CATEGORY_LABELS, VEHICLE_TYPE_LABELS } from '../labels'
import type { ParkingRequest, ParkingSession, Payment } from '../types'
import { ChargeStatusBadge, MoneyText, PaymentStatusBadge, Plate, RequestStatusBadge, SessionStatusBadge, SlotText } from './ParkingBits'

interface QueryLike<T> {
  data: Page<T> | undefined
  isLoading: boolean
  isFetching: boolean
  error: unknown
  refetch: () => unknown
}

function pagination<T>(query: QueryLike<T>, onPageChange: (page: number) => void, onSizeChange?: (size: number) => void) {
  const d = query.data
  return d ? { page: d.number, size: d.size, totalElements: d.totalElements, totalPages: d.totalPages, onPageChange, onSizeChange } : undefined
}

// ================================================================ sessions

const sCol = columnHelper<ParkingSession>()

export type SessionColumnSet = 'movements' | 'paid' | 'visitor' | 'vehicle'

/** Entry/exit sessions. Times, charges and statuses are the server's; nothing is derived except the duration shown. */
export function SessionsTable({
  query,
  variant = 'movements',
  onPageChange,
  onSizeChange,
  emptyTitle = 'No vehicle movements',
  emptyDescription,
  filtered,
  caption = 'Parking sessions',
}: {
  query: QueryLike<ParkingSession>
  variant?: SessionColumnSet
  onPageChange: (page: number) => void
  onSizeChange?: (size: number) => void
  emptyTitle?: string
  emptyDescription?: ReactNode
  filtered?: boolean
  caption?: string
}) {
  const navigate = useNavigate()
  const columns = useMemo<Columns<ParkingSession>>(() => {
    const vehicle = sCol.accessor('vehicleNumber', {
      header: 'Vehicle',
      cell: ({ row }) => (
        <div className="flex flex-col items-start gap-1">
          <Link to={`/society/parking/sessions/${row.original.id}`} className="hover:opacity-80" aria-label={`Session of ${row.original.vehicleNumber}`}>
            <Plate number={row.original.vehicleNumber} />
          </Link>
          <span className="text-xs text-muted-foreground">
            {VEHICLE_TYPE_LABELS[row.original.vehicleType]}
            {variant === 'movements' && <> · <span className="text-foreground">{VEHICLE_CATEGORY_LABELS[row.original.category]}</span></>}
            {row.original.emergencyOverride && (
              <Badge tone="danger" className="ml-1.5">
                <ShieldAlert className="size-3" /> Override
              </Badge>
            )}
          </span>
        </div>
      ),
    })
    const who = sCol.display({
      id: 'who',
      header: variant === 'visitor' ? 'Visitor · flat' : 'Flat / visitor',
      cell: ({ row }) => (
        <span className="text-sm">
          {row.original.visitorName && <span className="block text-heading">{row.original.visitorName}</span>}
          <span className="text-muted-foreground">{row.original.flat?.label ?? (row.original.category === 'PAID' ? 'Public' : '—')}</span>
        </span>
      ),
    })
    const gate = sCol.display({
      id: 'gate',
      header: 'Gate',
      meta: { hideOnTablet: true },
      cell: ({ row }) => (
        <span className="whitespace-nowrap text-xs text-muted-foreground">
          {row.original.entryGate?.name ?? '—'}
          {row.original.exitGate && row.original.exitGate.id !== row.original.entryGate?.id && <span className="block">out: {row.original.exitGate.name}</span>}
        </span>
      ),
    })
    const slot = sCol.display({
      id: 'slot',
      header: 'Slot',
      cell: ({ row }) =>
        row.original.slot ? (
          <span className="whitespace-nowrap">
            <span className="font-medium text-heading">{row.original.slot.number}</span>
            <span className="block max-w-36 truncate text-xs text-muted-foreground" title={row.original.slot.area.name}>{row.original.slot.area.name}</span>
          </span>
        ) : (
          <span className="text-muted-foreground">No slot</span>
        ),
    })
    // Entry, exit and duration in one column (same layout as the visitor log).
    const times = sCol.accessor('entryAt', {
      id: 'times',
      header: 'Entry / exit',
      cell: ({ row }) => {
        const s = row.original
        return (
          <span className="whitespace-nowrap text-sm">
            In {formatDateTime(s.entryAt)}
            <span className="block text-xs text-muted-foreground">
              {s.status === 'CANCELLED' ? 'Entry cancelled' : s.exitAt ? `Out ${formatDateTime(s.exitAt)} · ${formatDuration(s.entryAt, s.exitAt)}` : `Inside for ${formatDuration(s.entryAt)}`}
            </span>
          </span>
        )
      },
    })
    const status = sCol.accessor('status', { header: 'Status', cell: ({ getValue }) => <SessionStatusBadge status={getValue()} /> })
    const recordedBy = sCol.accessor('recordedBy', { header: 'Recorded by', meta: { hideOnTablet: true }, cell: ({ getValue }) => <span className="text-sm text-muted-foreground">{getValue() ?? '—'}</span> })
    const charges = sCol.display({
      id: 'charges',
      header: 'Charges',
      cell: ({ row }) => {
        const c = row.original.charges
        if (!c) return <span className="text-muted-foreground">—</span>
        return (
          <span className="flex flex-col items-start gap-1">
            <MoneyText value={c.final ?? c.estimated} className="font-medium text-heading" />
            <ChargeStatusBadge status={c.paymentStatus} />
          </span>
        )
      },
    })
    const rate = sCol.display({ id: 'rate', header: 'Applied rate', meta: { hideOnTablet: true }, cell: ({ row }) => <span className="text-sm">{row.original.charges?.rate?.name ?? '—'}</span> })
    const sessionId = sCol.accessor('id', { header: 'Session', meta: { hideOnTablet: true }, cell: ({ getValue }) => <span className="font-mono text-xs text-muted-foreground">{getValue().slice(0, 8).toUpperCase()}</span> })
    const validUntil = sCol.accessor('validUntil', { header: 'Allowed until', cell: ({ getValue }) => <span className="whitespace-nowrap">{getValue() ? formatDateTime(getValue()) : '—'}</span> })
    switch (variant) {
      case 'paid':
        return [sessionId, vehicle, slot, times, rate, charges, status]
      case 'visitor':
        return [vehicle, who, slot, times, validUntil, status]
      case 'vehicle':
        return [times, slot, gate, recordedBy, status]
      default:
        return [vehicle, who, gate, slot, times, status, recordedBy]
    }
  }, [variant])

  return (
    <DataTable
      caption={caption}
      columns={columns}
      data={query.data?.content}
      getRowId={(s) => s.id}
      isLoading={query.isLoading}
      isFetching={query.isFetching}
      error={query.error}
      onRetry={() => query.refetch()}
      filtered={filtered}
      emptyTitle={emptyTitle}
      emptyDescription={emptyDescription}
      onRowClick={(s) => navigate(`/society/parking/sessions/${s.id}`)}
      renderCard={(s) => (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <Plate number={s.vehicleNumber} />
            <SessionStatusBadge status={s.status} />
          </div>
          <p className="text-xs text-muted-foreground">
            {VEHICLE_CATEGORY_LABELS[s.category]}
            {s.visitorName ? ` · ${s.visitorName}` : ''}
            {s.flat ? ` · ${s.flat.label}` : ''}
            {s.slot ? ` · slot ${s.slot.number}` : ''}
          </p>
          <p className="text-xs text-muted-foreground">
            In {formatDateTime(s.entryAt)}
            {s.exitAt ? ` · out ${formatDateTime(s.exitAt)}` : ` · ${formatDuration(s.entryAt)} inside`}
          </p>
          {s.charges && (
            <p className="flex items-center gap-2 text-xs">
              <MoneyText value={s.charges.final ?? s.charges.estimated} className="font-medium text-heading" />
              <ChargeStatusBadge status={s.charges.paymentStatus} />
            </p>
          )}
        </div>
      )}
      pagination={pagination(query, onPageChange, onSizeChange)}
    />
  )
}

// ================================================================ requests

const rCol = columnHelper<ParkingRequest>()

export function RequestsTable({
  query,
  visitor,
  onPageChange,
  onSizeChange,
  emptyTitle,
  emptyDescription,
  filtered,
}: {
  query: QueryLike<ParkingRequest>
  visitor?: boolean
  onPageChange: (page: number) => void
  onSizeChange?: (size: number) => void
  emptyTitle: string
  emptyDescription?: ReactNode
  filtered?: boolean
}) {
  const navigate = useNavigate()
  const columns = useMemo<Columns<ParkingRequest>>(() => {
    const ref = rCol.accessor('referenceNumber', {
      header: 'Request',
      cell: ({ row }) => (
        <div>
          <Link to={`/society/parking/requests/${row.original.id}`} className="font-medium text-heading hover:underline">
            {visitor ? (row.original.visitor?.name ?? 'Visitor') : REQUEST_TYPE_LABELS[row.original.type]}
          </Link>
          <span className="block font-mono text-xs text-muted-foreground">{row.original.referenceNumber}</span>
        </div>
      ),
    })
    const flat = rCol.display({ id: 'flat', header: 'Flat', cell: ({ row }) => <span className="whitespace-nowrap font-medium text-heading">{row.original.flat?.label ?? '—'}</span> })
    const vehicle = rCol.display({
      id: 'vehicle',
      header: 'Vehicle',
      cell: ({ row }) => (
        <span className="flex flex-col items-start gap-1">
          <Plate number={row.original.vehicleNumber} />
          {row.original.vehicleType && <span className="text-xs text-muted-foreground">{VEHICLE_TYPE_LABELS[row.original.vehicleType]}</span>}
        </span>
      ),
    })
    const period = rCol.display({
      id: 'period',
      header: visitor ? 'Expected' : 'Period',
      cell: ({ row }) => {
        const r = row.original
        const from = r.visitor?.expectedArrival ?? r.validFrom
        const until = r.visitor?.expectedDeparture ?? r.validUntil
        if (!from && !until) return <span className="text-muted-foreground">Open-ended</span>
        return (
          <span className="whitespace-nowrap text-sm">
            {formatDateTime(from)}
            <span className="block text-xs text-muted-foreground">until {until ? formatDateTime(until) : 'no end'}</span>
          </span>
        )
      },
    })
    const slot = rCol.display({ id: 'slot', header: 'Slot', cell: ({ row }) => <SlotText slot={row.original.assignedSlot} /> })
    const requested = rCol.accessor('createdAt', {
      header: 'Requested',
      meta: { hideOnTablet: true },
      cell: ({ row }) => (
        <span className="text-sm">
          {formatRelative(row.original.createdAt)}
          {row.original.requestedBy && <span className="block text-xs text-muted-foreground">by {row.original.requestedBy}</span>}
        </span>
      ),
    })
    const status = rCol.accessor('status', {
      header: 'Status',
      cell: ({ row }) => (
        <span className="flex flex-col items-start gap-1">
          <RequestStatusBadge status={row.original.status} />
          {row.original.autoApproved && <span className="text-xs text-muted-foreground">Auto-approved</span>}
        </span>
      ),
    })
    return visitor ? [ref, vehicle, flat, period, slot, requested, status] : [ref, flat, vehicle, period, slot, requested, status]
  }, [visitor])

  return (
    <DataTable
      caption={visitor ? 'Visitor parking requests' : 'Parking requests'}
      columns={columns}
      data={query.data?.content}
      getRowId={(r) => r.id}
      isLoading={query.isLoading}
      isFetching={query.isFetching}
      error={query.error}
      onRetry={() => query.refetch()}
      filtered={filtered}
      emptyTitle={emptyTitle}
      emptyDescription={emptyDescription}
      onRowClick={(r) => navigate(`/society/parking/requests/${r.id}`)}
      renderCard={(r) => (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-medium text-heading">{visitor ? (r.visitor?.name ?? 'Visitor') : REQUEST_TYPE_LABELS[r.type]}</span>
            <RequestStatusBadge status={r.status} />
          </div>
          <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            {r.flat?.label} <Plate number={r.vehicleNumber} /> {formatRelative(r.createdAt)}
          </p>
        </div>
      )}
      pagination={pagination(query, onPageChange, onSizeChange)}
    />
  )
}

// ================================================================ payments

const pCol = columnHelper<Payment>()

export function PaymentsTable({
  query,
  onPageChange,
  onSizeChange,
  actions,
  emptyTitle = 'No payments',
  emptyDescription,
  filtered,
}: {
  query: QueryLike<Payment>
  onPageChange: (page: number) => void
  onSizeChange?: (size: number) => void
  actions?: (payment: Payment) => ReactNode
  emptyTitle?: string
  emptyDescription?: ReactNode
  filtered?: boolean
}) {
  const navigate = useNavigate()
  const columns = useMemo<Columns<Payment>>(
    () => [
      pCol.accessor('id', {
        header: 'Payment',
        cell: ({ row }) => (
          <div>
            <Link to={`/society/parking/payments/${row.original.id}`} className="font-mono text-xs font-medium text-heading hover:underline">
              {row.original.id.slice(0, 8).toUpperCase()}
            </Link>
            <span className="block text-xs text-muted-foreground">{PAYMENT_PURPOSE_LABELS[row.original.purpose]}</span>
          </div>
        ),
      }),
      pCol.accessor('vehicleNumber', { header: 'Vehicle', cell: ({ getValue }) => <Plate number={getValue()} /> }),
      pCol.accessor('amount', { header: 'Amount', meta: { className: 'text-right', headerClassName: 'text-right' }, cell: ({ getValue }) => <MoneyText value={getValue()} className="font-medium text-heading" /> }),
      pCol.accessor('method', { header: 'Method', cell: ({ getValue }) => (getValue() ? PAYMENT_METHOD_LABELS[getValue()!] : <span className="text-muted-foreground">—</span>) }),
      pCol.accessor('status', { header: 'Status', cell: ({ getValue }) => <PaymentStatusBadge status={getValue()} /> }),
      pCol.accessor('reference', { header: 'Reference', meta: { hideOnTablet: true }, cell: ({ getValue }) => <span className="text-xs text-muted-foreground">{getValue() ?? '—'}</span> }),
      pCol.display({
        id: 'date',
        header: 'Date',
        cell: ({ row }) => <span className="whitespace-nowrap text-sm">{formatDateTime(row.original.paidAt ?? row.original.createdAt)}</span>,
      }),
      pCol.accessor('recordedBy', { header: 'Recorded by', meta: { hideOnTablet: true }, cell: ({ getValue }) => <span className="text-sm text-muted-foreground">{getValue() ?? '—'}</span> }),
      ...(actions ? [pCol.display({ id: 'actions', header: () => <span className="sr-only">Actions</span>, meta: { className: 'text-right' }, cell: ({ row }) => actions(row.original) })] : []),
    ],
    [actions],
  )
  return (
    <DataTable
      caption="Parking payments"
      columns={columns}
      data={query.data?.content}
      getRowId={(p) => p.id}
      isLoading={query.isLoading}
      isFetching={query.isFetching}
      error={query.error}
      onRetry={() => query.refetch()}
      filtered={filtered}
      emptyTitle={emptyTitle}
      emptyDescription={emptyDescription}
      onRowClick={(p) => navigate(`/society/parking/payments/${p.id}`)}
      renderCard={(p) => (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <MoneyText value={p.amount} className="font-semibold text-heading" />
            <PaymentStatusBadge status={p.status} />
          </div>
          <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <Plate number={p.vehicleNumber} /> {p.method ? PAYMENT_METHOD_LABELS[p.method] : '—'} · {formatDateTime(p.paidAt ?? p.createdAt)}
          </p>
          {actions && <div className="flex justify-end">{actions(p)}</div>}
        </div>
      )}
      pagination={pagination(query, onPageChange, onSizeChange)}
    />
  )
}
