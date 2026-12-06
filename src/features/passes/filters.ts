import type { CsvColumn } from '@/utils/csv'
import { labelOf } from '@/types/labels'
import { GATE_PASS_PURPOSE_LABELS, GATE_PASS_STATUS_LABELS, KID_PASS_STATUS_LABELS } from './labels'
import type { GatePass, KidExitPass, PassFilters } from './types'

// The contract can only split passes into CURRENT / PAST, so every filter below runs in the browser over all loaded
// passes. Pure functions, shared by the tables and the CSV export (which exports the whole filtered set).

/** Start of a local calendar day, e.g. "2026-11-30" → that midnight in the browser's time zone (epoch ms). */
function localDayStart(day: string): number {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(y, m - 1, d).getTime()
}

/** True when [validFrom, validUntil] overlaps the inclusive local-date range [from, to] (either side optional). */
export function overlapsRange(validFrom: string, validUntil: string, from?: string, to?: string): boolean {
  if (from && Date.parse(validUntil) < localDayStart(from)) return false
  if (to && Date.parse(validFrom) >= localDayStart(to) + 24 * 3_600_000) return false
  return true
}

function matchesText(q: string | undefined, ...values: (string | null | undefined)[]) {
  const needle = q?.trim().toLowerCase()
  return !needle || values.some((v) => v?.toLowerCase().includes(needle))
}

export function filterGatePasses(passes: GatePass[], f: PassFilters): GatePass[] {
  return passes.filter(
    (p) =>
      overlapsRange(p.validFrom, p.validUntil, f.from, f.to) &&
      (!f.flatId || p.flat.id === f.flatId) &&
      (!f.status || p.status === f.status) &&
      (!f.type || p.purpose === f.type) &&
      matchesText(f.q, p.code, p.carrier.name, p.vehicleNumber, p.flat.label, ...p.items.map((i) => i.name)),
  )
}

export function filterKidPasses(passes: KidExitPass[], f: PassFilters): KidExitPass[] {
  return passes.filter(
    (p) =>
      overlapsRange(p.validFrom, p.validUntil, f.from, f.to) &&
      (!f.flatId || p.flat.id === f.flatId) &&
      (!f.status || p.status === f.status) &&
      (!f.type || (f.type === 'ALONE' ? p.companion === null : p.companion !== null)) &&
      matchesText(f.q, p.child.name, p.companion, p.flat.label, p.createdBy.name),
  )
}

export const hasPassFilters = (f: PassFilters) => !!(f.from || f.to || f.flatId || f.status || f.type || f.q?.trim())

/**
 * CSV filename: `<kind>-<from>-to-<to>.csv` for a date range, `<kind>-from-<from>.csv` / `<kind>-until-<to>.csv` for
 * an open range, `<kind>-all-dates.csv` without dates (same style as `parking-report-<from>-to-<to>`).
 */
export function passExportFilename(kind: 'gate-passes' | 'kid-exit-passes', f: Pick<PassFilters, 'from' | 'to'>): string {
  if (f.from && f.to) return `${kind}-${f.from}-to-${f.to}.csv`
  if (f.from) return `${kind}-from-${f.from}.csv`
  if (f.to) return `${kind}-until-${f.to}.csv`
  return `${kind}-all-dates.csv`
}

/** Instants are exported as ISO-8601 (UTC) and mobile numbers are left out, like the visitor export. */
export const GATE_PASS_CSV: CsvColumn<GatePass>[] = [
  { header: 'Code', value: (p) => p.code },
  { header: 'Flat', value: (p) => p.flat.label },
  { header: 'Purpose', value: (p) => labelOf(GATE_PASS_PURPOSE_LABELS, p.purpose) },
  { header: 'Items', value: (p) => p.items.map((i) => `${i.name} x${i.quantity}`).join('; ') },
  { header: 'Carrier', value: (p) => p.carrier.name },
  { header: 'Vehicle', value: (p) => p.vehicleNumber },
  { header: 'Valid from', value: (p) => p.validFrom },
  { header: 'Valid until', value: (p) => p.validUntil },
  { header: 'Status', value: (p) => labelOf(GATE_PASS_STATUS_LABELS, p.status) },
  { header: 'Checked at', value: (p) => p.checkedAt },
  { header: 'Checked by', value: (p) => p.checkedBy },
  { header: 'Gate', value: (p) => p.gate?.name },
  { header: 'Rejection reason', value: (p) => p.rejectionReason },
  { header: 'Created by', value: (p) => p.createdBy.name },
  { header: 'Created at', value: (p) => p.createdAt },
]

export const KID_PASS_CSV: CsvColumn<KidExitPass>[] = [
  { header: 'Flat', value: (p) => p.flat.label },
  { header: 'Child', value: (p) => p.child.name },
  { header: 'Companion', value: (p) => p.companion ?? 'Alone' },
  { header: 'Note', value: (p) => p.note },
  { header: 'Valid from', value: (p) => p.validFrom },
  { header: 'Valid until', value: (p) => p.validUntil },
  { header: 'Status', value: (p) => labelOf(KID_PASS_STATUS_LABELS, p.status) },
  { header: 'Exit at', value: (p) => p.exitAt },
  { header: 'Exit gate', value: (p) => p.exitGate?.name },
  { header: 'Exit recorded by', value: (p) => p.exitRecordedBy },
  { header: 'Return at', value: (p) => p.returnAt },
  { header: 'Return recorded by', value: (p) => p.returnRecordedBy },
  { header: 'Created by', value: (p) => p.createdBy.name },
  { header: 'Created at', value: (p) => p.createdAt },
]
