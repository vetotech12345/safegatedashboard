import type { CsvColumn } from '@/utils/csv'
import { AGEING_BUCKETS } from './labels'
import type { Defaulter } from './types'

/** CSV: amounts as plain decimal strings (spreadsheet-friendly), one row per flat. File: maintenance-defaulters-<asOf>.csv */
export const DEFAULTERS_CSV: CsvColumn<Defaulter>[] = [
  { header: 'Flat', value: (d) => d.flat.label },
  { header: 'Overdue bills', value: (d) => d.overdueBills },
  { header: 'Oldest due date', value: (d) => d.oldestDueDate },
  ...AGEING_BUCKETS.map((b) => ({ header: `${b.label} (INR)`, value: (d: Defaulter) => d.buckets[b.key].amount })),
  { header: 'Total overdue (INR)', value: (d) => d.totalOverdue.amount },
]
