// Pure helpers of the parking module (display formatting, picker rules) and the mock's pricing, which mirrors
// PricingCalculator.java so mock mode shows the same charges as the backend.
import { describe, expect, it } from 'vitest'
import { calculate } from '@/mocks/parkingModel'
import type { RateRow } from '@/mocks/parkingDb'
import { formatPlate, slotView } from './display'
import { formatMinutes, formatMoney, isZero } from './money'
import { defaultAllocationType, usagesForAllocation, usagesForRequest } from './rules'
import { previewSlotNumbers } from './schemas'
import type { ParkingSlot } from './types'

const slot = (over: Partial<ParkingSlot>): ParkingSlot => ({
  id: 's1', number: 'B1-001', area: { id: 'a1', name: 'Basement 1', level: 'B1' }, vehicleTypes: ['CAR'], vehicleType: 'CAR', usage: 'RESIDENT',
  status: 'AVAILABLE', operationalStatus: 'ACTIVE', allocated: false, occupied: false, reserved: false, occupiedBy: null, currentAllocation: null,
  outOfServiceReason: null, notes: null, createdAt: '2026-11-01T00:00:00Z', updatedAt: '2026-11-01T00:00:00Z', ...over,
})

describe('money and numbers (display only)', () => {
  it('formats server amounts in rupees without doing arithmetic', () => {
    expect(formatMoney({ amount: '70.80', currency: 'INR' })).toBe('₹70.80')
    expect(formatMoney({ amount: '1500.00', currency: 'INR' })).toBe('₹1,500.00')
    expect(formatMoney(null)).toBe('—')
    expect(isZero({ amount: '0.00', currency: 'INR' })).toBe(true)
    expect(formatMinutes(125)).toBe('2 h 5 min')
  })

  it('shows vehicle numbers in plate groups', () => {
    expect(formatPlate('MH12AB1234')).toBe('MH 12 AB 1234')
    expect(formatPlate('22BH1234AB')).toBe('22 BH 1234 AB')
    expect(formatPlate('XYZ123')).toBe('XYZ123')
  })

  it('previews bulk slot numbers', () => {
    expect(previewSlotNumbers('B1-', 1, 40, 3)).toEqual(['B1-001', 'B1-002', '…', 'B1-040'])
    expect(previewSlotNumbers('p-', 1, 2, 2)).toEqual(['P-01', 'P-02'])
    expect(previewSlotNumbers('B1-', 5, 1, 3)).toEqual([])
  })
})

describe('slot display state', () => {
  it('never confuses allocated with occupied', () => {
    expect(slotView(slot({}))).toBe('AVAILABLE')
    expect(slotView(slot({ allocated: true, reserved: true, status: 'RESERVED' }))).toBe('ALLOCATED')
    expect(slotView(slot({ occupied: true, status: 'OCCUPIED' }))).toBe('OCCUPIED')
    expect(slotView(slot({ allocated: true, occupied: true, status: 'OCCUPIED' }))).toBe('OCCUPIED')
    expect(slotView(slot({ usage: 'RESERVED', reserved: true, status: 'RESERVED' }))).toBe('RESERVED')
    expect(slotView(slot({ operationalStatus: 'OUT_OF_SERVICE', status: 'BLOCKED' }))).toBe('OUT_OF_SERVICE')
  })
})

describe('picker rules (copies of the backend rules, used only to pre-filter)', () => {
  it('matches the slot usages the backend accepts per allocation and request type', () => {
    expect(usagesForAllocation('PERMANENT')).toEqual(['RESIDENT', 'COMMON'])
    expect(usagesForAllocation('PAID')).toEqual(['PAID', 'COMMON', 'RESIDENT'])
    expect(usagesForAllocation('SOCIETY', 'STAFF')).toEqual(['STAFF', 'RESERVED'])
    expect(usagesForRequest({ type: 'VISITOR_SLOT', rate: null })).toEqual(['VISITOR', 'COMMON'])
    expect(defaultAllocationType('VISITOR')).toBe('VISITOR')
    expect(defaultAllocationType('EMERGENCY')).toBe('SOCIETY')
  })
})

describe('mock pricing mirrors PricingCalculator.java', () => {
  const rate: RateRow = {
    id: 'r', societyId: 's', code: 'PUB-CAR-HR', name: 'Public car', description: null, areaId: null, vehicleType: 'CAR', appliesTo: 'PUBLIC', billingUnit: 'HOURLY',
    amountPaise: 3000, freeMinutes: 0, gracePeriodMinutes: 15, maxPerDayPaise: null, overstayHourlyPaise: null, taxPercent: 18, taxLabel: 'GST 18%',
    effectiveFrom: null, effectiveUntil: null, active: true, createdAt: '2026-01-01T00:00:00Z',
  }
  const t0 = Date.parse('2026-11-12T10:00:00Z')
  const minutes = (m: number) => t0 + m * 60_000

  it('prices the backend contract example: ₹30/h, grace 15 min, GST 18 %, 2 h 5 min → ₹70.80', () => {
    const charge = calculate(rate, 'INR', t0, minutes(125), null, 15)
    expect(charge.subtotal).toBe(6000)
    expect(charge.tax).toBe(1080)
    expect(charge.total).toBe(7080)
  })

  it('makes stays within the society grace period free and caps hourly plans per day', () => {
    expect(calculate(rate, 'INR', t0, minutes(10), null, 15).total).toBe(0)
    const capped = calculate({ ...rate, maxPerDayPaise: 30000 }, 'INR', t0, minutes(26 * 60), null, 15)
    // 1 day at the cap (₹300) + 2 h × ₹30 = ₹360 + 18 % GST
    expect(capped.subtotal).toBe(36000)
    expect(capped.total).toBe(42480)
  })
})
