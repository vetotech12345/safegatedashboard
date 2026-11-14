import { Ban, CarFront, CircleDot, ExternalLink, KeyRound, Lock, Pencil, Wrench } from 'lucide-react'
import { Link } from 'react-router'
import { NotAvailable } from '@/components/feedback/States'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, SheetContent } from '@/components/ui/dialog'
import { cn } from '@/utils/cn'
import { formatDateTime } from '@/utils/format'
import { SLOT_VIEW_LABELS, slotAriaLabel, slotView, type SlotView } from '../display'
import { ALLOCATION_TYPE_LABELS, PARKING_USAGE_LABELS, VEHICLE_TYPE_LABELS } from '../labels'
import type { ParkingSlot } from '../types'
import { AllocationStatusBadge, Fact, Plate, VehicleTypeIcon } from './ParkingBits'

const VIEW_STYLES: Record<SlotView, string> = {
  AVAILABLE: 'border-success/45 bg-success-soft',
  ALLOCATED: 'border-accent/45 bg-accent-soft',
  OCCUPIED: 'border-primary bg-primary-soft ring-1 ring-primary/40',
  RESERVED: 'border-warning/45 bg-warning-soft',
  OUT_OF_SERVICE: 'border-border bg-[repeating-linear-gradient(135deg,var(--surface-muted)_0_6px,var(--surface)_6px_12px)] text-muted-foreground',
}

const SWATCH: Record<SlotView, string> = {
  AVAILABLE: 'border-success/60 bg-success-soft',
  ALLOCATED: 'border-accent/60 bg-accent-soft',
  OCCUPIED: 'border-primary bg-primary-soft',
  RESERVED: 'border-warning/60 bg-warning-soft',
  OUT_OF_SERVICE: 'border-border bg-[repeating-linear-gradient(135deg,var(--surface-muted)_0_3px,var(--surface)_3px_6px)]',
}

const VIEW_ICON: Record<SlotView, typeof CarFront> = { AVAILABLE: CircleDot, ALLOCATED: KeyRound, OCCUPIED: CarFront, RESERVED: Lock, OUT_OF_SERVICE: Ban }

export function SlotLegend({ slots, className }: { slots?: ParkingSlot[]; className?: string }) {
  const counts = new Map<SlotView, number>()
  slots?.forEach((s) => counts.set(slotView(s), (counts.get(slotView(s)) ?? 0) + 1))
  return (
    <ul className={cn('flex flex-wrap gap-x-4 gap-y-2 text-xs text-foreground', className)} aria-label="Slot legend">
      {(Object.keys(SLOT_VIEW_LABELS) as SlotView[]).map((view) => {
        const Icon = VIEW_ICON[view]
        return (
          <li key={view} className="flex items-center gap-1.5">
            <span className={cn('flex size-4 items-center justify-center rounded border', SWATCH[view])} aria-hidden>
              <Icon className="size-2.5" />
            </span>
            {SLOT_VIEW_LABELS[view]}
            {slots && <span className="tabular text-muted-foreground">({counts.get(view) ?? 0})</span>}
          </li>
        )
      })}
    </ul>
  )
}

/**
 * Schematic parking grid in slot-number order. It does not represent real positions: the backend stores no
 * coordinates for slots.
 */
export function SlotGrid({ slots, onSelect, selectedId }: { slots: ParkingSlot[]; onSelect?: (slot: ParkingSlot) => void; selectedId?: string | null }) {
  return (
    <ul className="grid grid-cols-[repeat(auto-fill,minmax(7rem,1fr))] gap-2" aria-label="Parking slots">
      {slots.map((slot) => {
        const view = slotView(slot)
        const Icon = VIEW_ICON[view]
        const holder = slot.currentAllocation?.flat?.label ?? (slot.currentAllocation ? ALLOCATION_TYPE_LABELS[slot.currentAllocation.allocationType] : null)
        // Third line: who holds the slot (key icon) or what it is for. Occupied cards keep allocation visible.
        const sub =
          view === 'OCCUPIED' || view === 'ALLOCATED' ? (
            slot.allocated ? (
              <span className="inline-flex items-center gap-1">
                <KeyRound className="size-2.5 shrink-0" aria-hidden />
                <span className="truncate">{holder ?? 'Allocated'}</span>
              </span>
            ) : (
              'Not allocated'
            )
          ) : view === 'OUT_OF_SERVICE' ? (
            slot.operationalStatus === 'OUT_OF_SERVICE' ? 'Out of service' : 'Area inactive'
          ) : (
            PARKING_USAGE_LABELS[slot.usage]
          )
        return (
          <li key={slot.id}>
            <button
              type="button"
              onClick={() => onSelect?.(slot)}
              aria-label={slotAriaLabel(slot)}
              aria-pressed={selectedId === slot.id}
              className={cn(
                'flex h-[4.75rem] w-full flex-col justify-between rounded-lg border-2 p-2 text-left transition-shadow hover:shadow-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
                VIEW_STYLES[view],
                selectedId === slot.id && 'ring-2 ring-ring ring-offset-2 ring-offset-background',
              )}
            >
              <span className="flex items-center justify-between gap-1">
                <span className="truncate text-[13px] font-semibold text-heading">{slot.number}</span>
                <VehicleTypeIcon type={slot.vehicleType} className="size-3.5" />
              </span>
              <span className="flex items-center gap-1 text-[11px] font-medium text-heading">
                <Icon className={cn('size-3 shrink-0', view === 'OCCUPIED' && 'text-primary')} aria-hidden />
                {view === 'OCCUPIED' && slot.occupiedBy ? (
                  <span className="truncate font-mono text-[10.5px] tracking-tight">{slot.occupiedBy}</span>
                ) : (
                  <span className="truncate">{SLOT_VIEW_LABELS[view].split(' · ')[0]}</span>
                )}
              </span>
              <span className="block truncate text-[10.5px] text-muted-foreground">{sub}</span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}

/** Side panel with one slot's details and the actions the admin may take. */
export function SlotDetailsPanel({
  slot,
  onOpenChange,
  canManageInventory,
  canAllocate,
  onAllocate,
  onEdit,
  onToggleService,
  onToggleReserved,
}: {
  slot: ParkingSlot | null
  onOpenChange: (open: boolean) => void
  canManageInventory: boolean
  canAllocate: boolean
  onAllocate: (slot: ParkingSlot) => void
  onEdit: (slot: ParkingSlot) => void
  onToggleService: (slot: ParkingSlot) => void
  onToggleReserved: (slot: ParkingSlot) => void
}) {
  const view = slot ? slotView(slot) : 'AVAILABLE'
  const a = slot?.currentAllocation
  return (
    <Dialog open={!!slot} onOpenChange={onOpenChange}>
      {slot && (
        <SheetContent title="Slot details" description={`Details of parking slot ${slot.number}`} className="w-[min(26rem,92vw)]">
          <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
            <div className="min-w-0">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{slot.area.name}{slot.area.level ? ` · ${slot.area.level}` : ''}</p>
              <h2 className="mt-0.5 text-lg font-semibold text-heading">Slot {slot.number}</h2>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <Badge tone={view === 'AVAILABLE' ? 'success' : view === 'OCCUPIED' ? 'primary' : view === 'ALLOCATED' ? 'accent' : view === 'RESERVED' ? 'warning' : 'danger'} dot>
                  {SLOT_VIEW_LABELS[view]}
                </Badge>
                <Badge>{PARKING_USAGE_LABELS[slot.usage]}</Badge>
              </div>
            </div>
            <DialogClose asChild>
              <Button variant="ghost" size="sm">Close</Button>
            </DialogClose>
          </div>
          <div className="scrollbar-thin flex-1 space-y-5 overflow-y-auto px-5 py-4">
            <section className="grid grid-cols-2 gap-4">
              <Fact label="Vehicle type">{VEHICLE_TYPE_LABELS[slot.vehicleType]}</Fact>
              <Fact label="Accepts">{slot.vehicleTypes.map((t) => VEHICLE_TYPE_LABELS[t]).join(', ')}</Fact>
              <Fact label="Operation">{slot.operationalStatus === 'ACTIVE' ? (slot.status === 'BLOCKED' ? 'Area inactive' : 'In service') : 'Out of service'}</Fact>
              <Fact label="Updated">{formatDateTime(slot.updatedAt)}</Fact>
            </section>
            {slot.outOfServiceReason && (
              <p className="rounded-lg border border-danger/25 bg-danger-soft px-3 py-2 text-sm text-danger">
                <Wrench className="mr-1.5 inline size-3.5" aria-hidden />
                {slot.outOfServiceReason}
              </p>
            )}

            <section>
              <h3 className="text-sm font-semibold text-heading">Allocation</h3>
              {a ? (
                <div className="mt-2 space-y-2 rounded-lg border border-border p-3 text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-heading">{ALLOCATION_TYPE_LABELS[a.allocationType]}</span>
                    <AllocationStatusBadge status={a.status} />
                  </div>
                  <p className="text-muted-foreground">
                    {a.flat ? `Flat ${a.flat.label}` : 'No flat'} · {a.vehicleNumber ? <Plate number={a.vehicleNumber} /> : 'no vehicle linked'}
                  </p>
                  <p className="text-xs text-muted-foreground">From {formatDateTime(a.validFrom)}{a.validUntil ? ` until ${formatDateTime(a.validUntil)}` : ' · no end date'}</p>
                  <Link className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline" to={`/society/parking/allocations?slotId=${slot.id}`}>
                    Allocation history <ExternalLink className="size-3" />
                  </Link>
                </div>
              ) : (
                <p className="mt-1 text-sm text-muted-foreground">{slot.reserved ? 'Reserved by the society; not allocated to anyone.' : 'Not allocated.'}</p>
              )}
            </section>

            <section>
              <h3 className="text-sm font-semibold text-heading">Current occupancy</h3>
              {slot.occupied ? (
                <div className="mt-2 flex items-center gap-2 text-sm">
                  <CarFront className="size-4 text-primary" aria-hidden />
                  <span>Vehicle inside:</span>
                  <Plate number={slot.occupiedBy} />
                  {slot.occupiedBy && (
                    <Link className="text-xs font-medium text-primary hover:underline" to={`/society/parking/sessions?view=inside&q=${encodeURIComponent(slot.occupiedBy)}`}>
                      Session
                    </Link>
                  )}
                </div>
              ) : (
                <p className="mt-1 text-sm text-muted-foreground">Vacant — no vehicle recorded inside.</p>
              )}
              <p className="mt-1 text-xs text-muted-foreground">Occupancy comes from guard entry/exit records, not from sensors.</p>
            </section>

            <NotAvailable title="Last activity">The backend does not return the last movement per slot yet (MISSING_PARKING_BACKEND_APIS MP-4).</NotAvailable>
            {slot.notes && <Fact label="Notes">{slot.notes}</Fact>}
          </div>
          {(canAllocate || canManageInventory) && (
            <div className="flex flex-wrap gap-2 border-t border-border px-5 py-3">
              {canAllocate && (
                <Button size="sm" onClick={() => onAllocate(slot)} disabled={slot.status === 'BLOCKED' || slot.allocated} title={slot.allocated ? 'Already allocated' : slot.status === 'BLOCKED' ? 'Out of service' : undefined}>
                  <KeyRound /> Allocate
                </Button>
              )}
              {canManageInventory && (
                <>
                  <Button size="sm" variant="outline" onClick={() => onEdit(slot)}>
                    <Pencil /> Edit
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => onToggleReserved(slot)} disabled={slot.operationalStatus !== 'ACTIVE'}>
                    <Lock /> {slot.usage === 'RESERVED' ? 'Release reservation' : 'Reserve'}
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => onToggleService(slot)}>
                    <Wrench /> {slot.operationalStatus === 'ACTIVE' ? 'Out of service' : 'Back in service'}
                  </Button>
                </>
              )}
            </div>
          )}
        </SheetContent>
      )}
    </Dialog>
  )
}
