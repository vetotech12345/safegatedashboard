import { DoorClosed, Pencil, Plus, Power } from 'lucide-react'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/feedback/ConfirmDialog'
import { EmptyState, ErrorState } from '@/components/feedback/States'
import { StatusBadge } from '@/components/feedback/StatusBadge'
import { PageHeader } from '@/components/layout/PageHeader'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { errorMessage } from '@/services/apiError'
import { GATE_TYPE_LABELS } from '@/types/labels'
import { formatDate } from '@/utils/format'
import { GateFormDialog } from '../components/GuardDialogs'
import { useGates, useGuards, useUpdateGateStatus } from '../hooks'
import type { Gate } from '../types'

export function GatesPage() {
  const gates = useGates()
  // Up to 100 guards to show who is assigned where (backend page limit).
  const guards = useGuards({ status: 'ACTIVE', size: 100 })
  const statusMutation = useUpdateGateStatus()
  const [editing, setEditing] = useState<Gate | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [toggling, setToggling] = useState<Gate | null>(null)

  const assigned = useMemo(() => {
    const map = new Map<string, { name: string; onDuty: boolean; shift: string | null }[]>()
    for (const g of guards.data?.content ?? []) {
      if (!g.assignment) continue
      const list = map.get(g.assignment.gate.id) ?? []
      list.push({ name: g.name, onDuty: g.onDuty, shift: g.assignment.shiftLabel })
      map.set(g.assignment.gate.id, list)
    }
    return map
  }, [guards.data])

  return (
    <>
      <PageHeader
        title="Gates"
        description="Entry points of the society. Guards are assigned to a gate and record visitors there."
        backTo="/society/guards"
        backLabel="Security guards"
        actions={<Button onClick={() => { setEditing(null); setFormOpen(true) }}><Plus /> Add gate</Button>}
      />
      {gates.isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-48 rounded-xl" />)}</div>
      ) : gates.error ? (
        <Card><ErrorState error={gates.error} onRetry={() => gates.refetch()} /></Card>
      ) : !gates.data?.length ? (
        <Card><EmptyState icon={<DoorClosed className="size-5" />} title="No gates yet" description="Add at least one gate so guards can be assigned." action={<Button onClick={() => setFormOpen(true)}><Plus /> Add gate</Button>} /></Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {gates.data.map((gate) => {
            const staff = assigned.get(gate.id) ?? []
            return (
              <Card key={gate.id} className="flex flex-col p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="flex size-10 items-center justify-center rounded-xl bg-accent-soft text-accent"><DoorClosed className="size-5" /></span>
                    <div>
                      <h3 className="font-semibold text-heading">{gate.name}</h3>
                      <p className="text-xs text-muted-foreground">{GATE_TYPE_LABELS[gate.gateType]} gate · since {formatDate(gate.createdAt)}</p>
                    </div>
                  </div>
                  <StatusBadge status={gate.status} />
                </div>
                <div className="mt-4 flex-1">
                  <p className="mb-1.5 text-xs font-medium text-muted-foreground">Assigned guards</p>
                  {staff.length ? (
                    <ul className="space-y-1.5">
                      {staff.map((s) => (
                        <li key={s.name} className="flex items-center justify-between gap-2 text-sm">
                          <span className="truncate text-heading">{s.name}</span>
                          <Badge tone={s.onDuty ? 'success' : 'neutral'} dot>{s.onDuty ? 'On duty' : s.shift ?? 'Off duty'}</Badge>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-muted-foreground">No guards assigned.</p>
                  )}
                </div>
                <div className="mt-5 flex gap-2">
                  <Button variant="outline" size="sm" className="flex-1" onClick={() => { setEditing(gate); setFormOpen(true) }}><Pencil /> Edit</Button>
                  <Button variant="outline" size="sm" className="flex-1" onClick={() => setToggling(gate)}><Power /> {gate.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}</Button>
                </div>
              </Card>
            )
          })}
        </div>
      )}
      <GateFormDialog gate={editing} open={formOpen} onOpenChange={setFormOpen} />
      <ConfirmDialog
        open={!!toggling}
        onOpenChange={(o) => !o && setToggling(null)}
        title={toggling?.status === 'ACTIVE' ? `Deactivate ${toggling?.name}?` : `Activate ${toggling?.name}?`}
        description={toggling?.status === 'ACTIVE' ? 'Guards assigned to an inactive gate cannot record entries until they are reassigned.' : 'Guards can be assigned to this gate again.'}
        confirmLabel={toggling?.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}
        destructive={toggling?.status === 'ACTIVE'}
        loading={statusMutation.isPending}
        onConfirm={() =>
          toggling &&
          statusMutation.mutate(
            { id: toggling.id, body: { status: toggling.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE' } },
            { onSuccess: () => { toast.success('Gate updated'); setToggling(null) }, onError: (e) => toast.error(errorMessage(e)) },
          )
        }
      />
    </>
  )
}
