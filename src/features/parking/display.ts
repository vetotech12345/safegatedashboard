/** Display helpers for parking data (no React; components live in ./components). */
import { VEHICLE_TYPE_LABELS } from './labels'
import type { AreaRef, ParkingSlot } from './types'

/** "MH12AB1234" → "MH 12 AB 1234"; Bharat series "22BH1234AB" → "22 BH 1234 AB". Display only. */
export function formatPlate(number: string | null | undefined): string {
  if (!number) return '—'
  const india = /^([A-Z]{2})(\d{1,2})([A-Z]{0,3})(\d{4})$/.exec(number)
  if (india) return [india[1], india[2], india[3], india[4]].filter(Boolean).join(' ')
  const bh = /^(\d{2})(BH)(\d{4})([A-Z]{1,2})$/.exec(number)
  if (bh) return `${bh[1]} ${bh[2]} ${bh[3]} ${bh[4]}`
  return number
}

export function areaLabel(area: AreaRef | null | undefined) {
  if (!area) return '—'
  return area.level ? `${area.name} (${area.level})` : area.name
}

/**
 * One display state per slot, by priority. Physical occupancy and allocation are separate facts in the API
 * (`occupied`, `allocated`); an occupied card also says whether the slot is allocated.
 */
export type SlotView = 'OUT_OF_SERVICE' | 'OCCUPIED' | 'ALLOCATED' | 'RESERVED' | 'AVAILABLE'

export function slotView(slot: ParkingSlot): SlotView {
  if (slot.status === 'BLOCKED') return 'OUT_OF_SERVICE'
  if (slot.occupied) return 'OCCUPIED'
  if (slot.allocated) return 'ALLOCATED'
  if (slot.reserved) return 'RESERVED'
  return 'AVAILABLE'
}

export const SLOT_VIEW_LABELS: Record<SlotView, string> = {
  AVAILABLE: 'Available',
  ALLOCATED: 'Allocated · vacant',
  OCCUPIED: 'Occupied',
  RESERVED: 'Reserved · vacant',
  OUT_OF_SERVICE: 'Out of service',
}

export function slotAriaLabel(slot: ParkingSlot) {
  const view = slotView(slot)
  const parts = [`Slot ${slot.number}`, VEHICLE_TYPE_LABELS[slot.vehicleType], SLOT_VIEW_LABELS[view]]
  if (view === 'OCCUPIED') parts.push(slot.allocated ? 'allocated' : 'not allocated')
  if (slot.currentAllocation?.flat) parts.push(`allocated to ${slot.currentAllocation.flat.label}`)
  if (slot.occupiedBy) parts.push(`vehicle ${slot.occupiedBy} inside`)
  return parts.join(', ')
}
