import { Download } from 'lucide-react'
import { useMemo, useState } from 'react'
import { PageHeader } from '@/components/layout/PageHeader'
import { columnHelper, type Columns } from '@/components/tables/columns'
import { DataTable } from '@/components/tables/DataTable'
import { TableToolbar } from '@/components/tables/TableToolbar'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { useToday } from '@/hooks/useToday'
import { downloadCsv } from '@/utils/csv'
import { formatDate } from '@/utils/format'
import { formatMoney, formatPaise, sumPaise } from '@/utils/money'
import { useDefaulters } from '../hooks'
import { DEFAULTERS_CSV } from '../csv'
import { AGEING_BUCKETS } from '../labels'
import type { Defaulter } from '../types'

const col = columnHelper<Defaulter>()

/** Overdue balances by flat with ageing buckets, as of a date. */
export function DefaultersPage() {
  const today = useToday()
  const [asOf, setAsOf] = useState(today)
  const defaulters = useDefaulters(asOf)
  const rows = defaulters.data

  // Totals are summed in integer paise (never floats).
  const totals = useMemo(() => {
    if (!rows) return null
    return {
      flats: rows.length,
      total: sumPaise(rows.map((r) => r.totalOverdue)),
      buckets: {
        days0to30: sumPaise(rows.map((r) => r.buckets.days0to30)),
        days31to60: sumPaise(rows.map((r) => r.buckets.days31to60)),
        days61to90: sumPaise(rows.map((r) => r.buckets.days61to90)),
        days90plus: sumPaise(rows.map((r) => r.buckets.days90plus)),
      },
    }
  }, [rows])

  const columns = useMemo<Columns<Defaulter>>(
    () => [
      col.accessor((d) => d.flat.label, { id: 'flat', header: 'Flat', cell: ({ getValue }) => <span className="font-medium text-heading">{getValue()}</span> }),
      col.accessor('overdueBills', { header: 'Overdue bills' }),
      col.accessor('oldestDueDate', { header: 'Oldest due', cell: ({ getValue }) => formatDate(getValue()) }),
      ...AGEING_BUCKETS.map((b) => col.display({ id: b.key, header: b.label, cell: ({ row }) => <span className="tabular-nums">{formatMoney(row.original.buckets[b.key])}</span> })),
      col.accessor('totalOverdue', { header: 'Total overdue', cell: ({ getValue }) => <span className="font-semibold tabular-nums text-heading">{formatMoney(getValue())}</span> }),
    ],
    [],
  )

  return (
    <>
      <PageHeader title="Defaulters" description="Flats with overdue maintenance, by how long it has been overdue (days after the due date)." backTo="/society/billing" backLabel="Maintenance bills" />
      <TableToolbar
        actions={
          <Button variant="outline" size="sm" disabled={!rows?.length} onClick={() => rows && downloadCsv(`maintenance-defaulters-${asOf}.csv`, rows, DEFAULTERS_CSV)}>
            <Download /> Export CSV
          </Button>
        }
      >
        <label className="flex items-center gap-2 text-sm">
          As of
          <Input type="date" aria-label="As of" className="w-44" value={asOf} max={today} onChange={(e) => e.target.value && setAsOf(e.target.value)} />
        </label>
      </TableToolbar>
      {totals && totals.flats > 0 && (
        <section aria-label="Overdue totals" className="mb-4 grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <Card className="p-4"><p className="text-xs text-muted-foreground">Flats overdue</p><p className="text-lg font-semibold text-heading">{totals.flats}</p></Card>
          <Card className="p-4"><p className="text-xs text-muted-foreground">Total overdue</p><p className="text-lg font-semibold text-danger">{formatPaise(totals.total)}</p></Card>
          {AGEING_BUCKETS.map((b) => (
            <Card key={b.key} className="p-4"><p className="text-xs text-muted-foreground">{b.label}</p><p className="text-lg font-semibold text-heading">{formatPaise(totals.buckets[b.key])}</p></Card>
          ))}
        </section>
      )}
      <DataTable
        caption="Defaulters"
        columns={columns}
        data={rows}
        getRowId={(d) => d.flat.id}
        isLoading={defaulters.isLoading}
        isFetching={defaulters.isFetching}
        error={defaulters.error}
        onRetry={() => defaulters.refetch()}
        emptyTitle="No overdue maintenance"
        emptyDescription={`Every bill due by ${formatDate(asOf)} is paid.`}
        renderCard={(d) => (
          <div>
            <div className="flex justify-between gap-2"><p className="font-medium text-heading">{d.flat.label}</p><p className="font-semibold text-danger">{formatMoney(d.totalOverdue)}</p></div>
            <p className="text-xs text-muted-foreground">{d.overdueBills} bills · oldest due {formatDate(d.oldestDueDate)}</p>
          </div>
        )}
      />
    </>
  )
}
