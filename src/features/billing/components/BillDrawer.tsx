import { StatusBadge } from '@/components/feedback/StatusBadge'
import { Badge } from '@/components/ui/badge'
import { Dialog, SheetContent } from '@/components/ui/dialog'
import { labelOf } from '@/types/labels'
import { formatDate, formatDateTime } from '@/utils/format'
import { formatMoney } from '@/utils/money'
import { BILL_STATUS_LABELS, PAYMENT_MODE_LABELS } from '../labels'
import { formatPeriod } from '../period'
import type { Bill } from '../types'

/** Read-only bill: its lines, totals and payments. */
export function BillDrawer({ bill, onOpenChange }: { bill: Bill | null; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={!!bill} onOpenChange={onOpenChange}>
      {bill && (
        <SheetContent title={`Bill ${bill.number}`} description={`${bill.flat.label} · ${formatPeriod(bill.period)}`} className="w-[min(28rem,92vw)]">
          <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={bill.status} labels={BILL_STATUS_LABELS} />
              {bill.overdue && <Badge tone="danger">Overdue</Badge>}
              <span className="text-muted-foreground">Due {formatDate(bill.dueDate)}</span>
            </div>
            <table className="w-full">
              <caption className="sr-only">Bill lines</caption>
              <tbody className="divide-y divide-border">
                {bill.lines.map((l) => (
                  <tr key={l.code}>
                    <td className="py-2">{l.name}<span className="block text-xs text-muted-foreground">{l.description}</span></td>
                    <td className="py-2 text-right tabular-nums">{formatMoney(l.amount)}</td>
                  </tr>
                ))}
                <tr className="font-medium text-heading"><td className="py-2">Total</td><td className="py-2 text-right tabular-nums">{formatMoney(bill.total)}</td></tr>
                <tr><td className="py-2">Paid</td><td className="py-2 text-right tabular-nums">{formatMoney(bill.paid)}</td></tr>
                <tr className="font-semibold text-heading"><td className="py-2">Balance</td><td className="py-2 text-right tabular-nums">{formatMoney(bill.balance)}</td></tr>
              </tbody>
            </table>
            <section aria-label="Payments">
              <h3 className="mb-2 font-medium text-heading">Payments</h3>
              {bill.payments.length ? (
                <ul className="space-y-2">
                  {bill.payments.map((p) => (
                    <li key={p.id} className="rounded-lg border border-border p-3">
                      <div className="flex justify-between gap-2"><span className="font-medium">{formatMoney(p.amount)}</span><span>{labelOf(PAYMENT_MODE_LABELS, p.mode)}</span></div>
                      <p className="text-xs text-muted-foreground">Paid {formatDate(p.paidOn)}{p.reference ? ` · Ref ${p.reference}` : ''} · recorded by {p.recordedBy}, {formatDateTime(p.recordedAt)}</p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-muted-foreground">No payments yet.</p>
              )}
            </section>
          </div>
        </SheetContent>
      )}
    </Dialog>
  )
}
