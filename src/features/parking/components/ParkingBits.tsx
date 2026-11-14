import { Bike, CarFront, RefreshCw, Truck, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { StatusBadge } from '@/components/feedback/StatusBadge'
import type { BadgeTone } from '@/components/ui/badge'
import { cn } from '@/utils/cn'
import { formatTime } from '@/utils/format'
import {
  ALLOCATION_STATUS_LABELS,
  CHARGE_STATUS_LABELS,
  PAYMENT_STATUS_LABELS,
  PERMIT_STATUS_LABELS,
  REGISTRATION_STATUS_LABELS,
  REQUEST_STATUS_LABELS,
  SESSION_STATUS_LABELS,
  VEHICLE_TYPE_LABELS,
} from '../labels'
import { formatPlate } from '../display'
import { formatMoney } from '../money'
import type { Money, SlotRef, VehicleType } from '../types'

/** Vehicle number styled like a number plate (searchable text, tabular). */
export function Plate({ number, className }: { number: string | null | undefined; className?: string }) {
  if (!number) return <span className="text-muted-foreground">—</span>
  return (
    <span
      className={cn(
        'inline-flex items-center whitespace-nowrap rounded border border-heading/25 bg-surface px-1.5 py-0.5 font-mono text-[12.5px] font-semibold tracking-wide text-heading shadow-xs',
        className,
      )}
    >
      {formatPlate(number)}
    </span>
  )
}

const TYPE_ICONS: Record<VehicleType, LucideIcon> = { CAR: CarFront, BIKE: Bike, SCOOTER: Bike, OTHER: Truck }

export function VehicleTypeIcon({ type, className }: { type: VehicleType | null | undefined; className?: string }) {
  const Icon = TYPE_ICONS[type ?? 'CAR'] ?? CarFront
  return <Icon className={cn('size-4 shrink-0 text-muted-foreground', className)} aria-hidden />
}

export function VehicleTypeLabel({ type }: { type: VehicleType | null | undefined }) {
  if (!type) return <span className="text-muted-foreground">—</span>
  return (
    <span className="inline-flex items-center gap-1.5">
      <VehicleTypeIcon type={type} />
      {VEHICLE_TYPE_LABELS[type]}
    </span>
  )
}

/** Server amount, formatted (₹ for INR). */
export function MoneyText({ value, className, fallback }: { value: Money | null | undefined; className?: string; fallback?: string }) {
  return <span className={cn('tabular whitespace-nowrap', className)}>{formatMoney(value, fallback)}</span>
}

/** "B1-012 · Basement 1" */
export function SlotText({ slot, showArea = true }: { slot: SlotRef | null | undefined; showArea?: boolean }) {
  if (!slot) return <span className="text-muted-foreground">No slot</span>
  return (
    <span className="whitespace-nowrap">
      <span className="font-medium text-heading">{slot.number}</span>
      {showArea && <span className="text-muted-foreground"> · {slot.area.name}</span>}
    </span>
  )
}

export function RegistrationBadge({ status }: { status: string | null | undefined }) {
  return <StatusBadge status={status} labels={REGISTRATION_STATUS_LABELS} />
}

export function AllocationStatusBadge({ status }: { status: string | null | undefined }) {
  return <StatusBadge status={status} labels={ALLOCATION_STATUS_LABELS} tone={status === 'PENDING' ? 'warning' : undefined} />
}

export function PermitStatusBadge({ status }: { status: string | null | undefined }) {
  return <StatusBadge status={status} labels={PERMIT_STATUS_LABELS} />
}

export function RequestStatusBadge({ status }: { status: string | null | undefined }) {
  return <StatusBadge status={status} labels={REQUEST_STATUS_LABELS} />
}

const SESSION_TONES: Record<string, BadgeTone> = { ACTIVE: 'primary', OVERSTAY: 'danger', COMPLETED: 'neutral', CANCELLED: 'neutral' }

/** Session movement state: Inside / Overstay / Exited / Cancelled. */
export function SessionStatusBadge({ status }: { status: string | null | undefined }) {
  return <StatusBadge status={status} labels={SESSION_STATUS_LABELS} tone={status ? SESSION_TONES[status] : undefined} />
}

/** Payment record status. `PAID` is shown as "Confirmed". */
export function PaymentStatusBadge({ status }: { status: string | null | undefined }) {
  return <StatusBadge status={status} labels={PAYMENT_STATUS_LABELS} />
}

/** Payment state of a session's charges. */
export function ChargeStatusBadge({ status }: { status: string | null | undefined }) {
  return <StatusBadge status={status} labels={CHARGE_STATUS_LABELS} tone={status === 'PENDING' ? 'warning' : undefined} />
}

/** "Updated 10:42 · refreshes every 15 s" for polled views (the backend has no push channel). */
export function LiveUpdated({ updatedAt, intervalSeconds, fetching, className }: { updatedAt: number | undefined; intervalSeconds: number; fetching?: boolean; className?: string }) {
  if (!updatedAt) return null
  return (
    <span className={cn('inline-flex items-center gap-1.5 text-xs text-muted-foreground', className)} aria-live="polite">
      <RefreshCw className={cn('size-3', fetching && 'animate-spin')} aria-hidden />
      Updated {formatTime(new Date(updatedAt))} · refreshes every {intervalSeconds} s
    </span>
  )
}

const STAT_TONES = {
  primary: 'bg-primary-soft text-primary',
  accent: 'bg-accent-soft text-accent',
  success: 'bg-success-soft text-success',
  warning: 'bg-warning-soft text-warning',
  danger: 'bg-danger-soft text-danger',
  neutral: 'bg-surface-muted text-muted-foreground',
}

/** Same look as StatCard, for a formatted server amount (e.g. confirmed revenue). */
export function MoneyStatCard({ label, value, icon: Icon, tone = 'success', hint, to, loading }: {
  label: string
  value: Money | null | undefined
  icon: LucideIcon
  tone?: keyof typeof STAT_TONES
  hint?: ReactNode
  to?: string
  loading?: boolean
}) {
  const body = (
    <>
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-medium text-muted-foreground">{label}</p>
        <span className={cn('flex size-9 shrink-0 items-center justify-center rounded-lg', STAT_TONES[tone])}>
          <Icon className="size-[18px]" aria-hidden />
        </span>
      </div>
      {loading ? (
        <span className="mt-2 block h-8 w-24 animate-pulse rounded-md bg-surface-muted" />
      ) : (
        <p className="tabular mt-1 truncate text-[26px] font-semibold leading-tight tracking-tight text-heading">{formatMoney(value)}</p>
      )}
      {hint && <p className="mt-1 truncate text-xs text-muted-foreground">{hint}</p>}
    </>
  )
  const cls = 'block rounded-xl border border-border bg-surface p-4 shadow-xs transition-colors sm:p-5'
  return to ? (
    <Link to={to} className={cn(cls, 'hover:border-primary/40 hover:shadow-sm focus-visible:ring-2 focus-visible:ring-ring')}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  )
}

/** Small label/value pair for cards and panels. */
export function Fact({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn('min-w-0', className)}>
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
      <div className="mt-0.5 text-sm text-heading">{children}</div>
    </div>
  )
}
