import { FilePlus2, IndianRupee, Settings2, TriangleAlert } from 'lucide-react'
import { useCallback, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { StatusBadge } from '@/components/feedback/StatusBadge'
import { PageHeader } from '@/components/layout/PageHeader'
import { columnHelper, type Columns } from '@/components/tables/columns'
import { DataTable } from '@/components/tables/DataTable'
import { FilterSelect, TableToolbar } from '@/components/tables/TableToolbar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { FlatPicker } from '@/features/flats/components/FlatPicker'
import { useAccess } from '@/hooks/useAccess'
import { useListParams } from '@/hooks/useListParams'
import { optionsFrom } from '@/types/labels'
import { formatDate } from '@/utils/format'
import { formatMoney, toPaise } from '@/utils/money'
import { BillDrawer } from '../components/BillDrawer'
import { PaymentDialog } from '../components/PaymentDialog'
import { useBills } from '../hooks'
import { BILL_FILTER_LABELS, BILL_STATUS_LABELS } from '../labels'
import { formatPeriod, isPeriod } from '../period'
import type { Bill, BillListQuery, BillStatus } from '../types'

const col = columnHelper<Bill>()
const isBillStatus = (v: string | undefined): v is BillStatus => v === 'UNPAID' || v === 'PARTIALLY_PAID' || v === 'PAID'

export function BillsPage() {
  const { can } = useAccess()
  const canPay = can('BILLING_PAYMENT_RECORD')
  const canManage = can('BILLING_MANAGE')
  const list = useListParams()
  const { period, status, flatId } = list.filters
  const query: BillListQuery = {
    period: isPeriod(period) ? period : undefined,
    status: isBillStatus(status) ? status : undefined,
    overdue: status === 'OVERDUE' ? true : undefined,
    flatId,
    page: list.page,
    size: list.size,
  }
  const bills = useBills(query)
  const [paying, setPaying] = useState<Bill | null>(null)
  const [viewing, setViewing] = useState<Bill | null>(null)

  const renderActions = useCallback(
    (b: Bill) =>
      canPay && toPaise(b.balance.amount) > 0 ? (
        <Button size="sm" variant="outline" onClick={() => setPaying(b)} aria-label={`Record payment for ${b.number}`}>
          <IndianRupee /> Record payment
        </Button>
      ) : null,
    [canPay],
  )

  const columns = useMemo<Columns<Bill>>(
    () => [
      col.accessor('number', { header: 'Bill', cell: ({ getValue }) => <span className="font-mono text-xs font-medium text-heading">{getValue()}</span> }),
      col.accessor((b) => b.flat.label, { id: 'flat', header: 'Flat' }),
      col.accessor('period', { header: 'Month', cell: ({ getValue }) => formatPeriod(getValue()) }),
      col.accessor('dueDate', { header: 'Due', cell: ({ getValue }) => formatDate(getValue()) }),
      col.accessor('total', { header: 'Total', cell: ({ getValue }) => <span className="tabular-nums">{formatMoney(getValue())}</span> }),
      col.accessor('paid', { header: 'Paid', cell: ({ getValue }) => <span className="tabular-nums">{formatMoney(getValue())}</span> }),
      col.accessor('balance', { header: 'Balance', cell: ({ getValue }) => <span className="font-medium tabular-nums text-heading">{formatMoney(getValue())}</span> }),
      col.display({
        id: 'status',
        header: 'Status',
        cell: ({ row }) => (
          <span className="flex flex-wrap gap-1">
            <StatusBadge status={row.original.status} labels={BILL_STATUS_LABELS} />
            {row.original.overdue && <Badge tone="danger">Overdue</Badge>}
          </span>
        ),
      }),
      col.display({ id: 'actions', header: () => <span className="sr-only">Actions</span>, cell: ({ row }) => <div className="flex justify-end" onClick={(e) => e.stopPropagation()}>{renderActions(row.original)}</div> }),
    ],
    [renderActions],
  )

  return (
    <>
      <PageHeader
        title="Maintenance bills"
        description="Monthly bills per flat, generated from the society's rates. Record cash, UPI, bank and cheque payments here."
        actions={
          <>
            <Button variant="outline" asChild><Link to="/society/billing/defaulters"><TriangleAlert /> Defaulters</Link></Button>
            {canManage && <Button variant="outline" asChild><Link to="/society/billing/settings"><Settings2 /> Rates</Link></Button>}
            {canManage && <Button asChild><Link to="/society/billing/generate"><FilePlus2 /> Generate bills</Link></Button>}
          </>
        }
      />
      <TableToolbar showReset={!!(period || status || flatId)} onReset={() => list.setFilters({ period: undefined, status: undefined, flatId: undefined })}>
        <Input type="month" aria-label="Month" className="w-full sm:w-44" value={period ?? ''} onChange={(e) => list.setFilter('period', e.target.value || undefined)} />
        <FilterSelect label="Status" value={status} onChange={(v) => list.setFilter('status', v)} options={optionsFrom(BILL_FILTER_LABELS)} />
        <div className="w-full sm:w-44">
          <FlatPicker value={flatId} onChange={(id) => list.setFilter('flatId', id)} aria-label="Flat" />
        </div>
      </TableToolbar>
      <DataTable
        caption="Maintenance bills"
        columns={columns}
        data={bills.data?.content}
        getRowId={(b) => b.id}
        isLoading={bills.isLoading}
        isFetching={bills.isFetching}
        error={bills.error}
        onRetry={() => bills.refetch()}
        filtered={!!(period || status || flatId)}
        emptyTitle="No bills yet"
        emptyDescription="Set the rates, then generate the first month's bills."
        emptyAction={canManage ? <Button asChild><Link to="/society/billing/generate"><FilePlus2 /> Generate bills</Link></Button> : undefined}
        onRowClick={setViewing}
        pagination={bills.data && { page: bills.data.number, size: bills.data.size, totalElements: bills.data.totalElements, totalPages: bills.data.totalPages, onPageChange: list.setPage, onSizeChange: list.setSize }}
        renderCard={(b) => (
          <div>
            <div className="flex items-start justify-between gap-2">
              <p className="font-medium text-heading">{b.flat.label} · {formatPeriod(b.period)}</p>
              <span className="flex gap-1"><StatusBadge status={b.status} labels={BILL_STATUS_LABELS} />{b.overdue && <Badge tone="danger">Overdue</Badge>}</span>
            </div>
            <p className="text-xs text-muted-foreground">Balance {formatMoney(b.balance)} of {formatMoney(b.total)} · due {formatDate(b.dueDate)}</p>
            <div className="mt-2">{renderActions(b)}</div>
          </div>
        )}
      />
      <BillDrawer bill={viewing} onOpenChange={(o) => !o && setViewing(null)} />
      <PaymentDialog bill={paying} onOpenChange={(o) => !o && setPaying(null)} />
    </>
  )
}
