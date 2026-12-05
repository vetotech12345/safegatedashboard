import { Check, Download, UserPlus, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/feedback/ConfirmDialog'
import { StatusBadge } from '@/components/feedback/StatusBadge'
import { PageHeader } from '@/components/layout/PageHeader'
import { columnHelper, type Columns } from '@/components/tables/columns'
import { DataTable } from '@/components/tables/DataTable'
import { FilterSelect, SearchInput, TableToolbar } from '@/components/tables/TableToolbar'
import { Avatar } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { ExportButton } from '@/components/tables/ExportButton'
import { Button } from '@/components/ui/button'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useTowers } from '@/features/towers/hooks'
import { useAccess } from '@/hooks/useAccess'
import { useListParams } from '@/hooks/useListParams'
import { errorMessage } from '@/services/apiError'
import { OCCUPANCY_LABELS, RESIDENT_STATUS_LABELS, labelOf, optionsFrom } from '@/types/labels'
import { downloadCsv } from '@/utils/csv'
import { formatDate, formatRelative, maskMobile } from '@/utils/format'
import { AddResidentDialog } from '../components/ResidentDialogs'
import { useApproveResident, useRejectResident, useResidents } from '../hooks'
import type { Resident, ResidentStatus } from '../types'

const col = columnHelper<Resident>()

function ResidentsView({ pendingOnly }: { pendingOnly: boolean }) {
  const list = useListParams({ sort: pendingOnly ? 'createdAt,asc' : 'createdAt,desc' })
  const [searchParams, setSearchParams] = useSearchParams()
  const navigate = useNavigate()
  const towers = useTowers()
  const residents = useResidents({
    q: list.q || undefined,
    status: pendingOnly ? 'PENDING' : (list.filters.status as ResidentStatus | undefined),
    towerId: list.filters.towerId,
    flatId: list.filters.flatId,
    page: list.page,
    size: list.size,
    sort: list.sort,
  })
  const pendingCount = useResidents({ status: 'PENDING', size: 1 })
  const approve = useApproveResident()
  const reject = useRejectResident()
  const [rejecting, setRejecting] = useState<Resident | null>(null)
  const { can } = useAccess()
  const canApprove = can('RESIDENT_APPROVE')
  const canCreate = can('RESIDENT_CREATE')
  const adding = searchParams.get('new') === '1'
  const setAdding = (open: boolean) =>
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev)
      if (open) next.set('new', '1')
      else {
        next.delete('new')
        next.delete('flatId')
      }
      return next
    }, { replace: true })

  const columns = useMemo<Columns<Resident>>(
    () => [
      col.accessor('name', {
        header: 'Resident',
        cell: ({ row }) => (
          <div className="flex items-center gap-3">
            <Avatar name={row.original.name} size="sm" />
            <div className="min-w-0">
              <Link to={`/society/residents/${row.original.id}`} className="block truncate font-medium text-heading hover:underline">
                {row.original.name || 'Name not set'}
              </Link>
              <span className="tabular text-xs text-muted-foreground" aria-label="Mobile number (masked)">{maskMobile(row.original.mobile)}</span>
            </div>
          </div>
        ),
      }),
      col.accessor((r) => r.flat.label, { id: 'flat', header: 'Flat', cell: ({ getValue }) => <span className="whitespace-nowrap font-medium text-heading">{getValue()}</span> }),
      col.accessor('occupancy', {
        header: 'Type',
        cell: ({ row }) => (
          <span className="flex flex-wrap items-center gap-1.5">
            {labelOf(OCCUPANCY_LABELS, row.original.occupancy)}
            {row.original.primary && <Badge tone="primary">Primary</Badge>}
          </span>
        ),
      }),
      col.accessor('status', { header: 'Status', meta: { sortField: 'status' }, cell: ({ getValue }) => <StatusBadge status={getValue()} labels={RESIDENT_STATUS_LABELS} /> }),
      pendingOnly
        ? col.accessor('createdAt', { header: 'Requested', meta: { sortField: 'createdAt' }, cell: ({ getValue }) => formatRelative(getValue()) })
        : col.accessor('startDate', { header: 'Since', meta: { sortField: 'startDate', hideOnTablet: true }, cell: ({ getValue }) => formatDate(getValue()) }),
      col.display({
        id: 'actions',
        header: () => <span className="sr-only">Actions</span>,
        meta: { className: 'text-right' },
        cell: ({ row }) =>
          canApprove && row.original.status === 'PENDING' ? (
            <div className="flex justify-end gap-1.5">
              <Button
                size="sm"
                variant="outline"
                loading={approve.isPending && approve.variables === row.original.id}
                onClick={() =>
                  approve.mutate(row.original.id, {
                    onSuccess: (r) => toast.success(`${r.name} approved for ${r.flat.label}`),
                    onError: (e) => toast.error(errorMessage(e)),
                  })
                }
              >
                <Check className="text-success" /> Approve
              </Button>
              <Button size="sm" variant="outline" onClick={() => setRejecting(row.original)}>
                <X className="text-danger" /> Reject
              </Button>
            </div>
          ) : (
            <Button variant="ghost" size="sm" asChild>
              <Link to={`/society/residents/${row.original.id}`}>View</Link>
            </Button>
          ),
      }),
    ],
    [pendingOnly, approve, canApprove],
  )

  const pending = pendingCount.data?.totalElements ?? 0

  return (
    <>
      <PageHeader
        title={pendingOnly ? 'Pending resident approvals' : 'Residents'}
        description={pendingOnly ? 'Tenants and co-residents requested by flat owners in the mobile app.' : 'Owners and tenants of every flat. Each row is one person in one flat.'}
        actions={
          canCreate && (
            <Button onClick={() => setAdding(true)}>
              <UserPlus /> Add resident
            </Button>
          )
        }
      />
      <Tabs value={pendingOnly ? 'pending' : 'all'} onValueChange={(v) => navigate(v === 'pending' ? '/society/residents/pending' : '/society/residents')}>
        <TabsList className="mb-4">
          <TabsTrigger value="all">All residents</TabsTrigger>
          <TabsTrigger value="pending">
            Pending approvals {pending > 0 && <Badge tone="warning">{pending}</Badge>}
          </TabsTrigger>
        </TabsList>
      </Tabs>
      <TableToolbar
        showReset={list.hasActiveFilters}
        onReset={list.resetFilters}
        actions={
          <ExportButton
            variant="outline"
            size="sm"
            disabled={!residents.data?.content.length}
            onClick={() =>
              downloadCsv(pendingOnly ? 'pending-residents' : 'residents', residents.data?.content ?? [], [
                { header: 'Name', value: (r) => r.name },
                { header: 'Flat', value: (r) => r.flat.label },
                { header: 'Type', value: (r) => r.occupancy },
                { header: 'Primary', value: (r) => (r.primary ? 'Yes' : 'No') },
                { header: 'Status', value: (r) => r.status },
                { header: 'Since', value: (r) => r.startDate },
              ])
            }
          >
            <Download /> Export page
          </ExportButton>
        }
      >
        <SearchInput value={list.q} onChange={list.setQ} placeholder="Search name, mobile or flat…" />
        {!pendingOnly && (
          <FilterSelect label="Status" value={list.filters.status} onChange={(v) => list.setFilter('status', v)} options={optionsFrom(RESIDENT_STATUS_LABELS)} />
        )}
        <FilterSelect label="Tower" value={list.filters.towerId} onChange={(v) => list.setFilter('towerId', v)} options={(towers.data ?? []).map((t) => ({ value: t.id, label: t.name }))} />
      </TableToolbar>
      <DataTable
        caption={pendingOnly ? 'Pending resident requests' : 'Residents'}
        columns={columns}
        data={residents.data?.content}
        getRowId={(r) => r.id}
        isLoading={residents.isLoading}
        isFetching={residents.isFetching}
        error={residents.error}
        onRetry={() => residents.refetch()}
        sort={list.sort}
        onSortChange={list.setSort}
        filtered={list.hasActiveFilters}
        emptyTitle={pendingOnly ? 'No pending requests' : 'No residents yet'}
        emptyDescription={pendingOnly ? 'When a flat owner adds a tenant or co-resident in the app, the request appears here.' : 'Add residents to flats so they can use the mobile app.'}
        onRowClick={(r) => navigate(`/society/residents/${r.id}`)}
        renderCard={(r) => (
          <div>
            <div className="flex items-center gap-3">
              <Avatar name={r.name} size="sm" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium text-heading">{r.name || 'Name not set'}</p>
                <p className="text-xs text-muted-foreground">
                  {r.flat.label} · {labelOf(OCCUPANCY_LABELS, r.occupancy)} · {maskMobile(r.mobile)}
                </p>
              </div>
              <StatusBadge status={r.status} labels={RESIDENT_STATUS_LABELS} />
            </div>
            {canApprove && r.status === 'PENDING' && (
              <div className="mt-2.5 flex gap-2 pl-10">
                <Button
                  size="sm"
                  variant="outline"
                  className="flex-1"
                  loading={approve.isPending && approve.variables === r.id}
                  onClick={() =>
                    approve.mutate(r.id, {
                      onSuccess: (res) => toast.success(`${res.name} approved for ${res.flat.label}`),
                      onError: (e) => toast.error(errorMessage(e)),
                    })
                  }
                >
                  <Check className="text-success" /> Approve
                </Button>
                <Button size="sm" variant="outline" className="flex-1" onClick={() => setRejecting(r)}>
                  <X className="text-danger" /> Reject
                </Button>
              </div>
            )}
          </div>
        )}
        pagination={residents.data && { page: residents.data.number, size: residents.data.size, totalElements: residents.data.totalElements, totalPages: residents.data.totalPages, onPageChange: list.setPage, onSizeChange: list.setSize }}
      />

      <AddResidentDialog open={adding && canCreate} onOpenChange={setAdding} defaultFlatId={searchParams.get('flatId') ?? undefined} />
      <ConfirmDialog
        open={!!rejecting}
        onOpenChange={(o) => !o && setRejecting(null)}
        title={`Reject ${rejecting?.name ?? ''}?`}
        description={`The request for ${rejecting?.flat.label ?? ''} is closed. This cannot be undone.`}
        confirmLabel="Reject request"
        destructive
        reasonLabel="Reason"
        loading={reject.isPending}
        onConfirm={(reason) =>
          rejecting &&
          reject.mutate(
            { id: rejecting.id, reason },
            { onSuccess: () => { toast.success('Request rejected'); setRejecting(null) }, onError: (e) => toast.error(errorMessage(e)) },
          )
        }
      />
    </>
  )
}

export function ResidentsPage() {
  return <ResidentsView pendingOnly={false} />
}

export function PendingResidentsPage() {
  return <ResidentsView pendingOnly />
}
