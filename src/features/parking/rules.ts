/**
 * Copies of backend rules used ONLY to pre-filter pickers (e.g. which slots fit an allocation type). The backend
 * enforces every rule again and answers 409 SLOT_NOT_SUITABLE / ALLOCATION_CONFLICT when the choice is not valid.
 */
import type { AllocationType, ParkingRequest, ParkingSlot, ParkingUsage, VehicleCategory, VehicleType } from './types'

/** ParkingUsage.servingCategory */
function servingCategory(category: VehicleCategory): ParkingUsage[] {
  switch (category) {
    case 'RESIDENT':
      return ['RESIDENT', 'COMMON']
    case 'VISITOR':
      return ['VISITOR', 'COMMON']
    case 'PAID':
      return ['PAID', 'COMMON']
    default:
      return [category, 'RESERVED']
  }
}

/** ParkingAllocationService.usagesFor */
export function usagesForAllocation(type: AllocationType, category?: VehicleCategory | null): ParkingUsage[] {
  switch (type) {
    case 'PERMANENT':
    case 'TEMPORARY':
      return servingCategory('RESIDENT')
    case 'VISITOR':
      return servingCategory('VISITOR')
    case 'PAID':
      return ['PAID', 'COMMON', 'RESIDENT']
    case 'SOCIETY':
      return category && category !== 'RESIDENT' ? servingCategory(category) : ['SOCIETY', 'STAFF', 'SERVICE', 'EMERGENCY', 'RESERVED']
  }
}

/** A sensible allocation type for a slot the admin clicked. */
export function defaultAllocationType(usage: ParkingUsage): AllocationType {
  if (usage === 'VISITOR') return 'VISITOR'
  if (usage === 'PAID') return 'PAID'
  if (usage === 'RESIDENT' || usage === 'COMMON') return 'PERMANENT'
  return 'SOCIETY'
}

/** ParkingRequestService.usagesFor (visitor parking: VISITOR or PAID bays). */
export function usagesForRequest(r: Pick<ParkingRequest, 'type' | 'rate'>): ParkingUsage[] {
  switch (r.type) {
    case 'ADDITIONAL_SLOT':
    case 'TEMPORARY_PERMIT':
      return servingCategory('RESIDENT')
    case 'PAID_PERMIT':
      return ['PAID', 'COMMON', 'RESIDENT']
    case 'VISITOR_SLOT':
      return r.rate ? ['PAID', 'COMMON'] : ['VISITOR', 'COMMON']
  }
}

/** Slot is in service, not allocated, not reserved and empty right now (the server re-checks the period). */
export function isFreeNow(slot: ParkingSlot) {
  return slot.status === 'AVAILABLE'
}

export function slotAccepts(slot: ParkingSlot, vehicleType: VehicleType | null | undefined) {
  return !vehicleType || slot.vehicleTypes.includes(vehicleType)
}
