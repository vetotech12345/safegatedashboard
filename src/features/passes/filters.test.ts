// Browser-side pass filters, CSV columns and the export filename (pure functions, no API).
import { describe, expect, it } from 'vitest'
import { toCsv } from '@/utils/csv'
import { filterGatePasses, filterKidPasses, GATE_PASS_CSV, KID_PASS_CSV, overlapsRange, passExportFilename } from './filters'
import type { GatePass, KidExitPass } from './types'

/** Local-time instant for a calendar day and hour (the filters compare against local days). */
const at = (day: string, hour: number) => {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(y, m - 1, d, hour).toISOString()
}
const flat = (id: string) => ({ id, tower: 'A', wing: null, number: id, label: `A-${id}` })

function gate(id: string, o: Partial<GatePass>): GatePass {
  return {
    id, code: id.padStart(6, '0'), flat: flat('101'), purpose: 'SHIFTING', items: [{ name: 'Sofa', quantity: 1 }],
    carrier: { name: 'Raju', mobile: '9890011223' }, vehicleNumber: null,
    validFrom: at('2026-11-10', 10), validUntil: at('2026-11-10', 14), status: 'EXITED',
    createdBy: { name: 'Meera Joshi', mobile: null }, createdAt: at('2026-11-09', 10),
    checkedAt: null, checkedBy: null, gate: null, rejectionReason: null, history: [], ...o,
  }
}

function kid(id: string, o: Partial<KidExitPass>): KidExitPass {
  return {
    id, flat: flat('101'), child: { memberId: `m${id}`, name: 'Kabir Mehta' },
    validFrom: at('2026-11-10', 16), validUntil: at('2026-11-10', 18), status: 'RETURNED',
    createdBy: { name: 'Aarav Mehta', mobile: null }, createdAt: at('2026-11-10', 9),
    companion: null, note: null, exitAt: null, exitGate: null, exitRecordedBy: null, returnAt: null, returnRecordedBy: null, history: [], ...o,
  }
}

describe('date range (validity window overlaps the inclusive local days)', () => {
  const from = at('2026-11-10', 22)
  const until = at('2026-11-11', 2) // crosses midnight
  it.each([
    ['2026-11-10', '2026-11-10', true],
    ['2026-11-11', '2026-11-11', true],
    ['2026-11-12', undefined, false],
    [undefined, '2026-11-09', false],
    [undefined, undefined, true],
    ['2026-11-01', '2026-11-30', true],
  ])('from %s to %s → %s', (f, t, expected) => {
    expect(overlapsRange(from, until, f, t)).toBe(expected)
  })
})

describe('gate pass filter combinations', () => {
  const passes = [
    gate('1', {}),
    gate('2', { flat: flat('202'), purpose: 'REPAIR', status: 'REJECTED', rejectionReason: 'Items do not match' }),
    gate('3', { purpose: 'REPAIR', status: 'EXITED', validFrom: at('2026-11-20', 9), validUntil: at('2026-11-20', 11), carrier: { name: 'Sunil (QuickFix)', mobile: null } }),
    gate('4', { flat: flat('202'), purpose: 'SHIFTING', status: 'EXPIRED', validFrom: at('2026-11-20', 9), validUntil: at('2026-11-20', 11) }),
  ]
  const ids = (f: Parameters<typeof filterGatePasses>[1]) => filterGatePasses(passes, f).map((p) => p.id)

  it('combines date range, flat, status and purpose', () => {
    expect(ids({})).toEqual(['1', '2', '3', '4'])
    expect(ids({ from: '2026-11-15' })).toEqual(['3', '4'])
    expect(ids({ from: '2026-11-15', flatId: '202' })).toEqual(['4'])
    expect(ids({ type: 'REPAIR' })).toEqual(['2', '3'])
    expect(ids({ type: 'REPAIR', status: 'EXITED' })).toEqual(['3'])
    expect(ids({ type: 'REPAIR', status: 'EXITED', to: '2026-11-15' })).toEqual([])
    expect(ids({ flatId: '202', status: 'REJECTED', from: '2026-11-10', to: '2026-11-10' })).toEqual(['2'])
  })

  it('searches code, carrier, item and flat', () => {
    expect(ids({ q: 'quickfix' })).toEqual(['3'])
    expect(ids({ q: '000004' })).toEqual(['4'])
    expect(ids({ q: 'sofa', flatId: '202' })).toEqual(['2', '4'])
  })
})

describe('kid pass filter combinations', () => {
  const passes = [
    kid('1', {}),
    kid('2', { companion: 'Driver Ramu', status: 'EXITED', flat: flat('305') }),
    kid('3', { companion: 'Grandmother', status: 'RETURNED', validFrom: at('2026-11-25', 16), validUntil: at('2026-11-25', 18) }),
  ]
  const ids = (f: Parameters<typeof filterKidPasses>[1]) => filterKidPasses(passes, f).map((p) => p.id)

  it('filters alone vs accompanied, with status, flat and dates', () => {
    expect(ids({ type: 'ALONE' })).toEqual(['1'])
    expect(ids({ type: 'ACCOMPANIED' })).toEqual(['2', '3'])
    expect(ids({ type: 'ACCOMPANIED', status: 'RETURNED' })).toEqual(['3'])
    expect(ids({ type: 'ACCOMPANIED', to: '2026-11-20' })).toEqual(['2'])
    expect(ids({ flatId: '305', status: 'RETURNED' })).toEqual([])
    expect(ids({ q: 'ramu' })).toEqual(['2'])
  })
})

describe('export', () => {
  it('names the file after the date range', () => {
    expect(passExportFilename('gate-passes', { from: '2026-11-01', to: '2026-11-30' })).toBe('gate-passes-2026-11-01-to-2026-11-30.csv')
    expect(passExportFilename('gate-passes', { from: '2026-11-01' })).toBe('gate-passes-from-2026-11-01.csv')
    expect(passExportFilename('kid-exit-passes', { to: '2026-11-30' })).toBe('kid-exit-passes-until-2026-11-30.csv')
    expect(passExportFilename('kid-exit-passes', {})).toBe('kid-exit-passes-all-dates.csv')
  })

  it('writes one row per pass with readable labels and no mobile numbers', () => {
    const csv = toCsv([gate('2', { purpose: 'REPAIR', status: 'REJECTED', items: [{ name: 'TV', quantity: 1 }, { name: 'Remote', quantity: 2 }], rejectionReason: 'Items do not match' })], GATE_PASS_CSV)
    const [header, row] = csv.split('\r\n')
    expect(header).toBe('Code,Flat,Purpose,Items,Carrier,Vehicle,Valid from,Valid until,Status,Checked at,Checked by,Gate,Rejection reason,Created by,Created at')
    expect(row).toContain('000002,A-101,Repair,TV x1; Remote x2,Raju,')
    expect(row).toContain(',Rejected,')
    expect(row).toContain('Items do not match')
    expect(csv).not.toContain('9890011223')
    const kidCsv = toCsv([kid('1', {})], KID_PASS_CSV).split('\r\n')
    expect(kidCsv[0].startsWith('Flat,Child,Companion,Note')).toBe(true)
    expect(kidCsv[1].startsWith('A-101,Kabir Mehta,Alone,')).toBe(true)
  })
})
