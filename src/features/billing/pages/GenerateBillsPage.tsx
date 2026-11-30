import { Eye, FilePlus2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/feedback/ConfirmDialog'
import { InlineAlert, ListSkeleton } from '@/components/feedback/States'
import { PageHeader } from '@/components/layout/PageHeader'
import { columnHelper, type Columns } from '@/components/tables/columns'
import { DataTable } from '@/components/tables/DataTable'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { errorMessage } from '@/services/apiError'
import { formatDate } from '@/utils/format'
import { formatMoney } from '@/utils/money'
import { useGenerateBills, usePreviewBills, useRateConfig } from '../hooks'
import { formatPeriod, isPeriod, periodOf } from '../period'
import type { BillRunPreview, BillRunResult, Period } from '../types'

type PreviewRow = BillRunPreview['bills'][number]
const col = columnHelper<PreviewRow>()
const PAGE = 20

function newKey(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `run-${Date.now()}-${Math.random().toString(16).slice(2)}`
}

/** Generate a month's bills: preview first (nothing saved), then create. Running a month again creates nothing new. */
export function GenerateBillsPage() {
  const rates = useRateConfig()
  const previewMutation = usePreviewBills()
  const generate = useGenerateBills()
  const [period, setPeriod] = useState<Period>(() => periodOf(new Date()))
  const [preview, setPreview] = useState<BillRunPreview | null>(null)
  /** One key per preview: a retried or double-clicked "Create" sends the same key. */
  const [runKey, setRunKey] = useState('')
  const [confirming, setConfirming] = useState(false)
  const [result, setResult] = useState<BillRunResult | null>(null)
  const [page, setPage] = useState(0)

  const columns = useMemo<Columns<PreviewRow>>(
    () => [
      col.accessor((b) => b.flat.label, { id: 'flat', header: 'Flat' }),
      col.display({ id: 'lines', header: 'Charges', cell: ({ row }) => <span className="text-xs">{row.original.lines.map((l) => `${l.name} ${formatMoney(l.amount)}`).join(' · ')}</span> }),
      col.accessor('total', { header: 'Total', cell: ({ getValue }) => <span className="font-medium tabular-nums">{formatMoney(getValue())}</span> }),
    ],
    [],
  )

  const runPreview = () => {
    setResult(null)
    previewMutation.mutate(period, {
      onSuccess: (p) => { setPreview(p); setRunKey(newKey()); setPage(0) },
      onError: (e) => toast.error(errorMessage(e)),
    })
  }
  const shown = preview && preview.period === period ? preview : null

  return (
    <>
      <PageHeader title="Generate bills" description="Bills are created from the current rates for every flat that has no bill for the month yet." backTo="/society/billing" backLabel="Maintenance bills" />
      {rates.isLoading ? (
        <ListSkeleton rows={2} />
      ) : !rates.data ? (
        <InlineAlert tone="warning" title="Set the rates first">
          Bills are calculated from the society's rate configuration. <Link className="underline" to="/society/billing/settings">Set the rates</Link>
        </InlineAlert>
      ) : (
        <Card className="mb-4 flex flex-wrap items-end gap-3 p-5">
          <label className="space-y-1.5 text-sm">
            <span className="font-medium text-heading">Month</span>
            <Input type="month" value={period} onChange={(e) => isPeriod(e.target.value) && setPeriod(e.target.value)} className="w-48" aria-label="Month to bill" />
          </label>
          <Button variant="outline" onClick={runPreview} loading={previewMutation.isPending}><Eye /> Preview</Button>
        </Card>
      )}

      {result && (
        <InlineAlert tone="success" className="mb-4" title={`${formatPeriod(result.period)}: ${result.created} bills created`}>
          {result.skipped ? `${result.skipped} flats already had a bill for this month and were skipped. ` : ''}New bills total {formatMoney(result.total)}. <Link className="underline" to={`/society/billing?period=${result.period}`}>See the bills</Link>
        </InlineAlert>
      )}

      {shown && !result && (
        <section aria-label="Preview" className="space-y-4">
          <InlineAlert tone={shown.newBills ? 'info' : 'warning'} title={`Preview for ${formatPeriod(shown.period)} · due ${formatDate(shown.dueDate)}`}>
            {shown.newBills
              ? `${shown.newBills} new bills totalling ${formatMoney(shown.total)}. Nothing is saved until you create them.`
              : `Every flat already has a bill for ${formatPeriod(shown.period)}. Generating again creates nothing.`}
            {shown.alreadyBilled > 0 && shown.newBills > 0 && ` ${shown.alreadyBilled} flats already have one and will be skipped.`}
          </InlineAlert>
          {shown.warnings.length > 0 && (
            <InlineAlert tone="warning" title="Check these flats">
              <ul className="list-disc pl-5">{shown.warnings.map((w) => <li key={w}>{w}</li>)}</ul>
            </InlineAlert>
          )}
          {shown.newBills > 0 && (
            <>
              <DataTable
                caption="Bills to be created"
                columns={columns}
                data={shown.bills.slice(page * PAGE, (page + 1) * PAGE)}
                getRowId={(b) => b.flat.id}
                pagination={{ page, size: PAGE, totalElements: shown.bills.length, totalPages: Math.ceil(shown.bills.length / PAGE), onPageChange: setPage }}
              />
              <div className="flex justify-end">
                <Button onClick={() => setConfirming(true)}><FilePlus2 /> Create {shown.newBills} bills</Button>
              </div>
            </>
          )}
        </section>
      )}

      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={`Create ${shown?.newBills} bills for ${shown ? formatPeriod(shown.period) : ''}?`}
        description={`Residents are notified of their bills. Total ${shown ? formatMoney(shown.total) : ''}.`}
        confirmLabel="Create bills"
        loading={generate.isPending}
        onConfirm={() => {
          if (!shown) return
          generate.mutate(
            { period: shown.period, key: runKey },
            { onSuccess: (r) => { setConfirming(false); setResult(r); toast.success(`${r.created} bills created`) }, onError: (e) => toast.error(errorMessage(e)) },
          )
        }}
      />
    </>
  )
}
