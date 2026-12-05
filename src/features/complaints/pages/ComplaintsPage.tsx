import { Download, Paperclip } from 'lucide-react'
import { useMemo } from 'react'
import { Link, useNavigate } from 'react-router'
import { StatusBadge } from '@/components/feedback/StatusBadge'
import { PageHeader } from '@/components/layout/PageHeader'
import { columnHelper, type Columns } from '@/components/tables/columns'
import { DataTable } from '@/components/tables/DataTable'
import { FilterSelect, SearchInput, TableToolbar } from '@/components/tables/TableToolbar'
import { Badge } from '@/components/ui/badge'
import { ExportButton } from '@/components/tables/ExportButton'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useListParams } from '@/hooks/useListParams'
import { COMPLAINT_CATEGORY_LABELS, COMPLAINT_STATUS_LABELS, labelOf, optionsFrom } from '@/types/labels'
import { downloadCsv } from '@/utils/csv'
import { formatRelative } from '@/utils/format'
import { useComplaints } from '../hooks'
import type { Complaint, ComplaintCategory, ComplaintStatus } from '../types'

const col = columnHelper<Complaint>()
const TABS: { value: ComplaintStatus | 'ALL'; label: string }[] = [
  { value: 'ALL', label: 'All' },
  { value: 'OPEN', label: 'Open' },
  { value: 'IN_PROGRESS', label: 'In progress' },
  { value: 'RESOLVED', label: 'Resolved' },
  { value: 'CLOSED', label: 'Closed' },
]

function StatusCount({ status }: { status: ComplaintStatus }) {
  const q = useComplaints({ status, size: 1 })
  const n = q.data?.totalElements
  return n ? <Badge tone={status === 'OPEN' ? 'danger' : status === 'IN_PROGRESS' ? 'warning' : 'neutral'}>{n}</Badge> : null
}

export function ComplaintsPage() {
  const list = useListParams({ sort: 'updatedAt,desc' })
  const navigate = useNavigate()
  const status = list.filters.status as ComplaintStatus | undefined
  const complaints = useComplaints({
    q: list.q || undefined,
    status,
    category: list.filters.category as ComplaintCategory | undefined,
    page: list.page,
    size: list.size,
    sort: list.sort,
  })

  const columns = useMemo<Columns<Complaint>>(
    () => [
      col.accessor('title', {
        header: 'Complaint',
        cell: ({ row }) => (
          <div className="min-w-0 max-w-md">
            <Link to={`/society/complaints/${row.original.id}`} className="block truncate font-medium text-heading hover:underline">{row.original.title}</Link>
            <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
              {row.original.ticketNumber}
              {row.original.attachments.length > 0 && <Paperclip className="size-3" aria-label="Has attachments" />}
            </span>
          </div>
        ),
      }),
      col.accessor('category', { header: 'Category', cell: ({ getValue }) => labelOf(COMPLAINT_CATEGORY_LABELS, getValue()) }),
      col.accessor((c) => c.flat.label, { id: 'flat', header: 'Flat', cell: ({ row }) => <span><span className="font-medium text-heading">{row.original.flat.label}</span><span className="block text-xs text-muted-foreground">{row.original.raisedBy.name}</span></span> }),
      col.accessor((c) => c.assignedTo?.name ?? null, { id: 'assignee', header: 'Assigned to', meta: { hideOnTablet: true }, cell: ({ getValue }) => getValue() ?? <span className="text-muted-foreground">Unassigned</span> }),
      col.accessor('status', { header: 'Status', meta: { sortField: 'status' }, cell: ({ getValue }) => <StatusBadge status={getValue()} labels={COMPLAINT_STATUS_LABELS} /> }),
      col.accessor('createdAt', { header: 'Raised', meta: { sortField: 'createdAt', hideOnTablet: true }, cell: ({ getValue }) => formatRelative(getValue()) }),
      col.accessor('updatedAt', { header: 'Updated', meta: { sortField: 'updatedAt' }, cell: ({ getValue }) => formatRelative(getValue()) }),
    ],
    [],
  )

  return (
    <>
      <PageHeader title="Complaints" description="Issues raised by residents in the mobile app. Update the status to keep them informed." />
      <Tabs value={status ?? 'ALL'} onValueChange={(v) => list.setFilter('status', v === 'ALL' ? undefined : v)}>
        <TabsList className="mb-4">
          {TABS.map((t) => (
            <TabsTrigger key={t.value} value={t.value}>
              {t.label} {t.value !== 'ALL' && (t.value === 'OPEN' || t.value === 'IN_PROGRESS') && <StatusCount status={t.value} />}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      <TableToolbar
        showReset={!!(list.q || list.filters.category)}
        onReset={() => list.setFilters({ q: undefined, category: undefined })}
        actions={
          <ExportButton variant="outline" size="sm" disabled={!complaints.data?.content.length} onClick={() =>
            downloadCsv('complaints', complaints.data?.content ?? [], [
              { header: 'Ticket', value: (c) => c.ticketNumber },
              { header: 'Title', value: (c) => c.title },
              { header: 'Category', value: (c) => c.category },
              { header: 'Flat', value: (c) => c.flat.label },
              { header: 'Status', value: (c) => c.status },
              { header: 'Assigned to', value: (c) => c.assignedTo?.name },
              { header: 'Raised', value: (c) => c.createdAt },
              { header: 'Updated', value: (c) => c.updatedAt },
              { header: 'Resolved', value: (c) => c.resolvedAt },
            ])
          }>
            <Download /> Export page
          </ExportButton>
        }
      >
        <SearchInput value={list.q} onChange={list.setQ} placeholder="Search ticket, title or flat…" />
        <FilterSelect label="Category" value={list.filters.category} onChange={(v) => list.setFilter('category', v)} options={optionsFrom(COMPLAINT_CATEGORY_LABELS)} />
      </TableToolbar>
      <DataTable
        caption="Complaints"
        columns={columns}
        data={complaints.data?.content}
        getRowId={(c) => c.id}
        isLoading={complaints.isLoading}
        isFetching={complaints.isFetching}
        error={complaints.error}
        onRetry={() => complaints.refetch()}
        sort={list.sort}
        onSortChange={list.setSort}
        filtered={!!(list.q || list.filters.category)}
        emptyTitle={status ? `No ${COMPLAINT_STATUS_LABELS[status].toLowerCase()} complaints` : 'No complaints'}
        onRowClick={(c) => navigate(`/society/complaints/${c.id}`)}
        renderCard={(c) => (
          <div>
            <div className="flex items-start justify-between gap-2">
              <p className="min-w-0 truncate font-medium text-heading">{c.title}</p>
              <StatusBadge status={c.status} labels={COMPLAINT_STATUS_LABELS} />
            </div>
            <p className="text-xs text-muted-foreground">{c.ticketNumber} · {c.flat.label} · {labelOf(COMPLAINT_CATEGORY_LABELS, c.category)} · {formatRelative(c.updatedAt)}</p>
          </div>
        )}
        pagination={complaints.data && { page: complaints.data.number, size: complaints.data.size, totalElements: complaints.data.totalElements, totalPages: complaints.data.totalPages, onPageChange: list.setPage, onSizeChange: list.setSize }}
      />
    </>
  )
}
