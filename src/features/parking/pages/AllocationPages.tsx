import { ArrowLeftRight, Ban, CalendarClock, Download, MoreHorizontal, Pause, Play, Plus, Ticket, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/feedback/ConfirmDialog'
import { PageHeader } from '@/components/layout/PageHeader'
import { columnHelper, type Columns } from '@/components/tables/columns'
import { DataTable } from '@/components/tables/DataTable'
import { FilterSelect, SearchInput, TableToolbar } from '@/components/tables/TableToolbar'
import { Badge } from '@/components/ui/badge'
import { ExportButton } from '@/components/tables/ExportButton'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useAccess } from '@/hooks/useAccess'
import { useListParams } from '@/hooks/useListParams'
import { errorMessage } from '@/services/apiError'
import { optionsFrom } from '@/types/labels'
import { downloadCsv } from '@/utils/csv'
import { formatDate, formatDateTime } from '@/utils/format'
import { EditAllocationDialog, IssuePermitDialog, NewAllocationDialog, TransferAllocationDialog } from '../components/AllocationDialogs'
import { AllocationStatusBadge, PermitStatusBadge, Plate, SlotText } from '../components/ParkingBits'
import { useAllocations, usePermits, useRevokePermit, useUpdateAllocation } from '../hooks'
import { ALLOCATION_TYPE_LABELS, PERMIT_STATUS_LABELS, PERMIT_TYPE_LABELS, VEHICLE_TYPE_LABELS } from '../labels'
import type { Allocation, AllocationStatus, AllocationType, Permit, PermitStatus, PermitType } from '../types'

function AllocationTabs() {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  return (
    <Tabs value={pathname.startsWith('/society/parking/permits') ? 'permits' : 'allocations'} onValueChange={(v) => navigate(`/society/parking/${v}`)}>
      <TabsList className="mb-4">
        <TabsTrigger value="allocations">Slot allocations</TabsTrigger>
        <TabsTrigger value="permits">Parking permits</TabsTrigger>
      </TabsList>
    </Tabs>
  )
}

const STATUS_VIEWS: { id: string; label: string; status?: AllocationStatus }[] = [
  { id: 'active', label: 'Active', status: 'ACTIVE' },
  { id: 'pending', label: 'Awaiting payment', status: 'PENDING' },
  { id: 'suspended', label: 'Suspended', status: 'SUSPENDED' },
  { id: 'expired', label: 'Expired', status: 'EXPIRED' },
  { id: 'revoked', label: 'Cancelled', status: 'REVOKED' },
  { id: 'all', label: 'All' },
]

const aCol = columnHelper<Allocation>()

type StatusAction = { kind: 'SUSPENDED' | 'ACTIVE' | 'REVOKED'; allocation: Allocation }

export function AllocationsPage() {
  const list = useListParams()
  const { can } = useAccess()
  const canManage = can('PARKING_ALLOCATION_MANAGE')
  const view = STATUS_VIEWS.find((v) => v.id === list.filters.view) ?? STATUS_VIEWS[0]
  const allocations = useAllocations({
    status: view.status,
    type: list.filters.type as AllocationType | undefined,
    slotId: list.filters.slotId,
    vehicleId: list.filters.vehicleId,
    flatId: list.filters.flatId,
    page: list.page,
    size: list.size,
  })
  const update = useUpdateAllocation()
  const [creating, setCreating] = useState(false)
  const [editing, setEditing] = useState<Allocation | null>(null)
  const [moving, setMoving] = useState<Allocation | null>(null)
  const [statusAction, setStatusAction] = useState<StatusAction | null>(null)
  const scoped = list.filters.slotId || list.filters.vehicleId || list.filters.flatId

  const columns = useMemo<Columns<Allocation>>(
    () => [
      aCol.display({
        id: 'slot',
        header: 'Slot',
        cell: ({ row }) => (
          <Link to={`/society/parking/areas/${row.original.slot.area.id}`} className="hover:underline">
            <SlotText slot={row.original.slot} />
          </Link>
        ),
      }),
      aCol.accessor('allocationType', { header: 'Type', cell: ({ getValue }) => ALLOCATION_TYPE_LABELS[getValue()] }),
      aCol.display({ id: 'flat', header: 'Flat', cell: ({ row }) => <span className="whitespace-nowrap font-medium text-heading">{row.original.flat?.label ?? '—'}</span> }),
      aCol.display({
        id: 'vehicle',
        header: 'Vehicle',
        cell: ({ row }) =>
          row.original.vehicle ? (
            <Link to={`/society/parking/vehicles/${row.original.vehicle.id}`} className="flex flex-col items-start gap-1 hover:opacity-80">
              <Plate number={row.original.vehicle.registrationNumber} />
              <span className="text-xs text-muted-foreground">{VEHICLE_TYPE_LABELS[row.original.vehicle.vehicleType]}</span>
            </Link>
          ) : (
            <span className="text-muted-foreground">No vehicle</span>
          ),
      }),
      aCol.display({
        id: 'validity',
        header: 'Valid',
        cell: ({ row }) => (
          <span className="whitespace-nowrap text-sm">
            {formatDate(row.original.validFrom)}
            <span className="block text-xs text-muted-foreground">{row.original.validUntil ? `until ${formatDateTime(row.original.validUntil)}` : 'no end date'}</span>
          </span>
        ),
      }),
      aCol.display({
        id: 'permit',
        header: 'Permit',
        meta: { hideOnTablet: true },
        cell: ({ row }) => (row.original.permit ? <span className="font-mono text-xs">{row.original.permit.permitNumber}</span> : <span className="text-muted-foreground">—</span>),
      }),
      aCol.accessor('status', {
        header: 'Status',
        cell: ({ row }) => (
          <span className="flex flex-col items-start gap-1">
            <AllocationStatusBadge status={row.original.status} />
            {row.original.endReason && <span className="max-w-44 truncate text-xs text-muted-foreground" title={row.original.endReason}>{row.original.endReason}</span>}
          </span>
        ),
      }),
      aCol.display({
        id: 'actions',
        header: () => <span className="sr-only">Actions</span>,
        meta: { className: 'text-right' },
        cell: ({ row }) => {
          const a = row.original
          const live = a.status === 'ACTIVE' || a.status === 'PENDING' || a.status === 'SUSPENDED'
          if (!canManage || !live) return null
          return (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon-sm" aria-label={`Actions for allocation of ${a.slot.number}`}>
                  <MoreHorizontal />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                <DropdownMenuItem onSelect={() => setEditing(a)}><CalendarClock /> Extend / edit</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setMoving(a)}><ArrowLeftRight /> Reassign slot</DropdownMenuItem>
                {a.status === 'ACTIVE' && <DropdownMenuItem onSelect={() => setStatusAction({ kind: 'SUSPENDED', allocation: a })}><Pause /> Suspend</DropdownMenuItem>}
                {a.status === 'SUSPENDED' && <DropdownMenuItem onSelect={() => setStatusAction({ kind: 'ACTIVE', allocation: a })}><Play /> Resume</DropdownMenuItem>}
                <DropdownMenuSeparator />
                <DropdownMenuItem destructive onSelect={() => setStatusAction({ kind: 'REVOKED', allocation: a })}><Ban /> Cancel allocation</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )
        },
      }),
    ],
    [canManage],
  )

  const a = statusAction?.allocation
  return (
    <>
      <PageHeader
        title="Allocations & permits"
        description="Who may park where. The server prevents overlapping allocations of a slot or a vehicle."
        actions={canManage && <Button onClick={() => setCreating(true)}><Plus /> New allocation</Button>}
      />
      <AllocationTabs />
      <Tabs value={view.id} onValueChange={(v) => list.setFilter('view', v === 'active' ? undefined : v)}>
        <TabsList className="mb-4">
          {STATUS_VIEWS.map((v) => <TabsTrigger key={v.id} value={v.id}>{v.label}</TabsTrigger>)}
        </TabsList>
      </Tabs>
      <TableToolbar
        showReset={!!(list.filters.type || scoped)}
        onReset={() => list.setFilters({ type: undefined, slotId: undefined, vehicleId: undefined, flatId: undefined })}
        actions={
          <ExportButton
            variant="outline"
            size="sm"
            disabled={!allocations.data?.content.length}
            onClick={() =>
              downloadCsv('parking-allocations', allocations.data?.content ?? [], [
                { header: 'Slot', value: (x) => x.slot.number },
                { header: 'Area', value: (x) => x.slot.area.name },
                { header: 'Type', value: (x) => x.allocationType },
                { header: 'Flat', value: (x) => x.flat?.label },
                { header: 'Vehicle', value: (x) => x.vehicle?.registrationNumber },
                { header: 'Valid from', value: (x) => x.validFrom },
                { header: 'Valid until', value: (x) => x.validUntil },
                { header: 'Permit', value: (x) => x.permit?.permitNumber },
                { header: 'Status', value: (x) => x.status },
                { header: 'End reason', value: (x) => x.endReason },
              ])
            }
          >
            <Download /> Export page
          </ExportButton>
        }
      >
        <FilterSelect label="Type" value={list.filters.type} onChange={(v) => list.setFilter('type', v)} options={optionsFrom(ALLOCATION_TYPE_LABELS)} />
        {scoped && (
          <Badge tone="primary" className="h-8 gap-2 px-3">
            {list.filters.slotId ? 'One slot' : list.filters.vehicleId ? 'One vehicle' : 'One flat'}
            <button type="button" aria-label="Show all allocations" onClick={() => list.setFilters({ slotId: undefined, vehicleId: undefined, flatId: undefined })}>
              <X className="size-3.5" />
            </button>
          </Badge>
        )}
      </TableToolbar>
      <DataTable
        caption="Slot allocations"
        columns={columns}
        data={allocations.data?.content}
        getRowId={(x) => x.id}
        isLoading={allocations.isLoading}
        isFetching={allocations.isFetching}
        error={allocations.error}
        onRetry={() => allocations.refetch()}
        filtered={!!(list.filters.type || scoped)}
        emptyTitle={view.status === 'ACTIVE' ? 'No active allocations' : 'Nothing here'}
        emptyDescription="Allocate slots to flats and vehicles, or approve residents' requests."
        renderCard={(x) => (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <SlotText slot={x.slot} />
              <AllocationStatusBadge status={x.status} />
            </div>
            <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              {ALLOCATION_TYPE_LABELS[x.allocationType]} · {x.flat?.label ?? 'no flat'} {x.vehicle && <Plate number={x.vehicle.registrationNumber} />}
            </p>
            {canManage && (x.status === 'ACTIVE' || x.status === 'SUSPENDED' || x.status === 'PENDING') && (
              <div className="flex flex-wrap gap-2 pt-1">
                <Button size="sm" variant="outline" onClick={() => setEditing(x)}><CalendarClock /> Edit</Button>
                <Button size="sm" variant="outline" onClick={() => setMoving(x)}><ArrowLeftRight /> Reassign</Button>
                <Button size="sm" variant="outline" onClick={() => setStatusAction({ kind: 'REVOKED', allocation: x })}><Ban /> Cancel</Button>
              </div>
            )}
          </div>
        )}
        pagination={allocations.data && { page: allocations.data.number, size: allocations.data.size, totalElements: allocations.data.totalElements, totalPages: allocations.data.totalPages, onPageChange: list.setPage, onSizeChange: list.setSize }}
      />

      <NewAllocationDialog open={creating} onOpenChange={setCreating} />
      <EditAllocationDialog allocation={editing} onOpenChange={(o) => !o && setEditing(null)} />
      <TransferAllocationDialog allocation={moving} onOpenChange={(o) => !o && setMoving(null)} />
      <ConfirmDialog
        open={!!statusAction}
        onOpenChange={(o) => !o && setStatusAction(null)}
        title={statusAction?.kind === 'REVOKED' ? `Cancel the allocation of ${a?.slot.number}?` : statusAction?.kind === 'SUSPENDED' ? `Suspend the allocation of ${a?.slot.number}?` : `Resume the allocation of ${a?.slot.number}?`}
        description={
          statusAction?.kind === 'REVOKED'
            ? 'The slot is released and its permit revoked. The flat is notified. This cannot be undone.'
            : statusAction?.kind === 'SUSPENDED'
              ? 'The slot stays held, but the permit is suspended and the gate refuses entry until you resume it.'
              : 'The permit becomes active again.'
        }
        confirmLabel={statusAction?.kind === 'REVOKED' ? 'Cancel allocation' : statusAction?.kind === 'SUSPENDED' ? 'Suspend' : 'Resume'}
        destructive={statusAction?.kind !== 'ACTIVE'}
        reasonLabel={statusAction?.kind === 'ACTIVE' ? undefined : 'Reason'}
        loading={update.isPending}
        onConfirm={(reason) =>
          statusAction &&
          update.mutate(
            { id: statusAction.allocation.id, body: { status: statusAction.kind, reason: reason || null } },
            { onSuccess: () => { toast.success(statusAction.kind === 'REVOKED' ? 'Allocation cancelled' : statusAction.kind === 'SUSPENDED' ? 'Allocation suspended' : 'Allocation resumed'); setStatusAction(null) }, onError: (e) => toast.error(errorMessage(e)) },
          )
        }
      />
    </>
  )
}

// ================================================================ permits

const pCol = columnHelper<Permit>()

export function PermitsPage() {
  const list = useListParams()
  const { can } = useAccess()
  const canManage = can('PARKING_ALLOCATION_MANAGE')
  const permits = usePermits({ status: list.filters.status as PermitStatus | undefined, type: list.filters.type as PermitType | undefined, q: list.q || undefined, page: list.page, size: list.size })
  const revoke = useRevokePermit()
  const [issuing, setIssuing] = useState(false)
  const [revoking, setRevoking] = useState<Permit | null>(null)

  const columns = useMemo<Columns<Permit>>(
    () => [
      pCol.accessor('permitNumber', {
        header: 'Permit',
        cell: ({ row }) => (
          <span>
            <span className="font-mono text-xs font-semibold text-heading">{row.original.permitNumber}</span>
            <span className="block text-xs text-muted-foreground">{PERMIT_TYPE_LABELS[row.original.type]}</span>
          </span>
        ),
      }),
      pCol.accessor('vehicleNumber', {
        header: 'Vehicle',
        cell: ({ row }) =>
          row.original.vehicleId ? (
            <Link to={`/society/parking/vehicles/${row.original.vehicleId}`} className="hover:opacity-80"><Plate number={row.original.vehicleNumber} /></Link>
          ) : (
            <Plate number={row.original.vehicleNumber} />
          ),
      }),
      pCol.display({
        id: 'holder',
        header: 'Holder',
        cell: ({ row }) => (
          <span className="text-sm">
            {row.original.holderName ?? '—'}
            {row.original.flat && <span className="block text-xs text-muted-foreground">{row.original.flat.label}</span>}
          </span>
        ),
      }),
      pCol.display({ id: 'slot', header: 'Slot / area', meta: { hideOnTablet: true }, cell: ({ row }) => (row.original.slot ? <SlotText slot={row.original.slot} /> : <span className="text-sm text-muted-foreground">{row.original.area?.name ?? 'Any'}</span>) }),
      pCol.display({
        id: 'validity',
        header: 'Valid',
        cell: ({ row }) => (
          <span className="whitespace-nowrap text-sm">
            {formatDate(row.original.validFrom)}
            <span className="block text-xs text-muted-foreground">{row.original.validUntil ? `until ${formatDateTime(row.original.validUntil)}` : 'no end date'}</span>
          </span>
        ),
      }),
      pCol.accessor('issuedBy', { header: 'Issued by', meta: { hideOnTablet: true }, cell: ({ getValue }) => <span className="text-sm text-muted-foreground">{getValue() ?? '—'}</span> }),
      pCol.accessor('status', {
        header: 'Status',
        cell: ({ row }) => (
          <span className="flex flex-col items-start gap-1">
            <PermitStatusBadge status={row.original.status} />
            {row.original.revokeReason && <span className="max-w-44 truncate text-xs text-muted-foreground" title={row.original.revokeReason}>{row.original.revokeReason}</span>}
          </span>
        ),
      }),
      pCol.display({
        id: 'actions',
        header: () => <span className="sr-only">Actions</span>,
        meta: { className: 'text-right' },
        cell: ({ row }) =>
          canManage && ['ACTIVE', 'PENDING_PAYMENT', 'SUSPENDED'].includes(row.original.status) ? (
            <Button size="sm" variant="outline" onClick={() => setRevoking(row.original)}><Ban className="text-danger" /> Revoke</Button>
          ) : null,
      }),
    ],
    [canManage],
  )

  return (
    <>
      <PageHeader
        title="Allocations & permits"
        description="Permits are checked by the guard at the gate. Paid monthly permits activate once their payment is confirmed."
        actions={canManage && <Button onClick={() => setIssuing(true)}><Ticket /> Issue permit</Button>}
      />
      <AllocationTabs />
      <TableToolbar
        showReset={list.hasActiveFilters}
        onReset={list.resetFilters}
        actions={
          <ExportButton
            variant="outline"
            size="sm"
            disabled={!permits.data?.content.length}
            onClick={() =>
              downloadCsv('parking-permits', permits.data?.content ?? [], [
                { header: 'Permit', value: (p) => p.permitNumber },
                { header: 'Type', value: (p) => p.type },
                { header: 'Vehicle', value: (p) => p.vehicleNumber },
                { header: 'Holder', value: (p) => p.holderName },
                { header: 'Flat', value: (p) => p.flat?.label },
                { header: 'Slot', value: (p) => p.slot?.number },
                { header: 'Valid from', value: (p) => p.validFrom },
                { header: 'Valid until', value: (p) => p.validUntil },
                { header: 'Status', value: (p) => p.status },
                { header: 'Issued by', value: (p) => p.issuedBy },
              ])
            }
          >
            <Download /> Export page
          </ExportButton>
        }
      >
        <SearchInput value={list.q} onChange={list.setQ} placeholder="Permit number, vehicle or holder…" />
        <FilterSelect label="Status" value={list.filters.status} onChange={(v) => list.setFilter('status', v)} options={optionsFrom(PERMIT_STATUS_LABELS)} />
        <FilterSelect label="Type" value={list.filters.type} onChange={(v) => list.setFilter('type', v)} options={optionsFrom(PERMIT_TYPE_LABELS)} />
      </TableToolbar>
      <DataTable
        caption="Parking permits"
        columns={columns}
        data={permits.data?.content}
        getRowId={(p) => p.id}
        isLoading={permits.isLoading}
        isFetching={permits.isFetching}
        error={permits.error}
        onRetry={() => permits.refetch()}
        filtered={list.hasActiveFilters}
        emptyTitle="No permits yet"
        emptyDescription="Permits are issued with allocations, by approving requests, or here."
        renderCard={(p) => (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-xs font-semibold text-heading">{p.permitNumber}</span>
              <PermitStatusBadge status={p.status} />
            </div>
            <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <Plate number={p.vehicleNumber} /> {PERMIT_TYPE_LABELS[p.type]} · {p.validUntil ? `until ${formatDate(p.validUntil)}` : 'no end date'}
            </p>
          </div>
        )}
        pagination={permits.data && { page: permits.data.number, size: permits.data.size, totalElements: permits.data.totalElements, totalPages: permits.data.totalPages, onPageChange: list.setPage, onSizeChange: list.setSize }}
      />
      <IssuePermitDialog open={issuing} onOpenChange={setIssuing} />
      <ConfirmDialog
        open={!!revoking}
        onOpenChange={(o) => !o && setRevoking(null)}
        title={`Revoke permit ${revoking?.permitNumber}?`}
        description={`${revoking?.vehicleNumber} will be refused at the gate. A slot allocated with this permit is released. The holder is notified.`}
        confirmLabel="Revoke permit"
        destructive
        reasonLabel="Reason"
        reasonRequired
        loading={revoke.isPending}
        onConfirm={(reason) =>
          revoking &&
          revoke.mutate({ id: revoking.id, reason }, { onSuccess: (p) => { toast.success(`Permit ${p.permitNumber} revoked`); setRevoking(null) }, onError: (e) => toast.error(errorMessage(e)) })
        }
      />
    </>
  )
}
