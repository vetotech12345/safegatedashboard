import { Download, Info } from 'lucide-react'
import { useMemo } from 'react'
import { Link, useNavigate } from 'react-router'
import { PageHeader } from '@/components/layout/PageHeader'
import { columnHelper, type Columns } from '@/components/tables/columns'
import { DataTable } from '@/components/tables/DataTable'
import { FilterSelect, SearchInput, TableToolbar } from '@/components/tables/TableToolbar'
import { Avatar } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { ExportButton } from '@/components/tables/ExportButton'
import { Input } from '@/components/ui/input'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Tooltip } from '@/components/ui/tooltip'
import { FlatPicker } from '@/features/flats/components/FlatPicker'
import { useListParams } from '@/hooks/useListParams'
import { POLL } from '@/services/queryClient'
import { VISITOR_STATUS_LABELS, VISITOR_TYPE_LABELS, labelOf, optionsFrom } from '@/types/labels'
import { downloadCsv } from '@/utils/csv'
import { formatDateTime, formatDuration, localDateToIso, maskMobile, startOfTodayIso } from '@/utils/format'
import { ApprovalBadge, LiveIndicator, MovementBadge } from '../components/VisitorBits'
import { useInvitations, useVisitors } from '../hooks'
import type { Visitor, VisitorDisplayStatus, VisitorListQuery } from '../types'

const VIEWS = [
  { id: 'all', label: 'All visitors' },
  { id: 'today', label: 'Today' },
  { id: 'pending', label: 'Pending approval' },
  { id: 'approved', label: 'Approved' },
  { id: 'rejected', label: 'Rejected' },
  { id: 'inside', label: 'Inside now' },
  { id: 'history', label: 'Entry / exit history' },
  { id: 'invitations', label: 'Pre-approved invitations' },
] as const
type ViewId = (typeof VIEWS)[number]['id']

/** Each tab maps to a backend scope or status filter (GET /visitors). */
function queryFor(view: ViewId): VisitorListQuery {
  switch (view) {
    case 'today':
      return { scope: 'HISTORY', from: startOfTodayIso() }
    case 'pending':
      return { scope: 'PENDING' }
    case 'approved':
      return { status: 'APPROVED' }
    case 'rejected':
      return { status: 'REJECTED' }
    case 'inside':
      return { scope: 'INSIDE' }
    case 'history':
      return { status: 'CHECKED_OUT' }
    default:
      return { scope: 'HISTORY' }
  }
}

const col = columnHelper<Visitor>()

export function VisitorsPage() {
  const list = useListParams()
  const navigate = useNavigate()
  const view = (VIEWS.some((v) => v.id === list.filters.view) ? list.filters.view : 'all') as ViewId
  const isInvites = view === 'invitations'
  const base = queryFor(view)
  const query: VisitorListQuery = {
    ...base,
    status: base.status ?? (view === 'all' ? (list.filters.status as VisitorDisplayStatus | undefined) : undefined),
    q: list.q || undefined,
    flatId: list.filters.flatId,
    from: base.from ?? (list.filters.from ? localDateToIso(list.filters.from) : undefined),
    page: list.page,
    size: list.size,
  }
  const visitors = useVisitors(query, { enabled: !isInvites })
  const invitations = useInvitations({ page: list.page, size: list.size }, { enabled: isInvites })
  const active = isInvites ? invitations : visitors

  const columns = useMemo<Columns<Visitor>>(() => {
    const visitor = col.accessor('name', {
      header: 'Visitor',
      cell: ({ row }) => (
        <div className="flex items-center gap-3">
          <Avatar name={row.original.name} size="sm" />
          <div className="min-w-0">
            <Link to={`/society/visitors/${row.original.id}`} className="block truncate font-medium text-heading hover:underline">{row.original.name}</Link>
            <span className="tabular text-xs text-muted-foreground" aria-label="Mobile number (masked)">{maskMobile(row.original.mobile)}</span>
          </div>
        </div>
      ),
    })
    const type = col.accessor('type', {
      header: 'Type',
      meta: { hideOnTablet: true },
      cell: ({ row }) => (
        <span className="flex flex-col gap-1">
          {labelOf(VISITOR_TYPE_LABELS, row.original.type)}
          {row.original.source === 'INVITATION' && <Badge tone="accent" className="w-fit">Invitation</Badge>}
        </span>
      ),
    })
    const flat = col.accessor((v) => v.flat.label, { id: 'flat', header: 'Flat', cell: ({ getValue }) => <span className="whitespace-nowrap font-medium text-heading">{getValue()}</span> })
    const approval = col.display({ id: 'approval', header: 'Approval', cell: ({ row }) => <ApprovalBadge visitor={row.original} /> })
    const movement = col.display({ id: 'movement', header: 'Movement', cell: ({ row }) => <MovementBadge visitor={row.original} /> })
    if (isInvites) {
      return [
        visitor,
        flat,
        col.display({
          id: 'window',
          header: 'Valid',
          cell: ({ row }) => (
            <span className="text-xs">
              {formatDateTime(row.original.validFrom)}
              <span className="block text-muted-foreground">to {formatDateTime(row.original.validUntil)}</span>
            </span>
          ),
        }),
        col.accessor('guestCount', { header: 'Guests', meta: { hideOnTablet: true } }),
        col.accessor('createdBy', { header: 'Invited by', meta: { hideOnTablet: true }, cell: ({ getValue }) => getValue() ?? '—' }),
        approval,
        movement,
      ]
    }
    return [
      visitor,
      type,
      flat,
      col.accessor((v) => v.gate?.name ?? null, { id: 'gate', header: 'Gate', meta: { hideOnTablet: true }, cell: ({ getValue }) => getValue() ?? '—' }),
      col.accessor('purpose', { header: 'Purpose', meta: { hideOnTablet: true, className: 'max-w-48 truncate' }, cell: ({ getValue }) => getValue() ?? '—' }),
      approval,
      movement,
      col.display({
        id: 'times',
        header: 'Entry / exit',
        cell: ({ row }) => {
          const v = row.original
          if (!v.entryAt) return <span className="text-xs text-muted-foreground">Requested {formatDateTime(v.requestedAt)}</span>
          return (
            <span className="text-xs">
              In {formatDateTime(v.entryAt)}
              <span className="block text-muted-foreground">{v.exitAt ? `Out ${formatDateTime(v.exitAt)} · ${formatDuration(v.entryAt, v.exitAt)}` : `Inside for ${formatDuration(v.entryAt)}`}</span>
            </span>
          )
        },
      }),
    ]
  }, [isInvites])

  const exportCsv = () =>
    downloadCsv(`visitors-${view}`, active.data?.content ?? [], [
      { header: 'Name', value: (v) => v.name },
      { header: 'Type', value: (v) => v.type },
      { header: 'Source', value: (v) => v.source },
      { header: 'Flat', value: (v) => v.flat.label },
      { header: 'Gate', value: (v) => v.gate?.name },
      { header: 'Purpose', value: (v) => v.purpose },
      { header: 'Approval status', value: (v) => v.approvalStatus },
      { header: 'Movement status', value: (v) => v.movementStatus },
      { header: 'Requested', value: (v) => v.requestedAt },
      { header: 'Entry', value: (v) => v.entryAt },
      { header: 'Exit', value: (v) => v.exitAt },
    ])

  return (
    <>
      <PageHeader
        title="Visitors"
        description={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            Guards register visitors and residents approve them in the mobile app. This view is read-only.
            <LiveIndicator updatedAt={active.dataUpdatedAt} intervalSeconds={POLL.visitors / 1000} />
          </span>
        }
      />
      <Tabs value={view} onValueChange={(v) => list.setFilters({ view: v === 'all' ? undefined : v, status: undefined, from: undefined })}>
        <TabsList className="mb-4">
          {VIEWS.map((v) => (
            <TabsTrigger key={v.id} value={v.id}>{v.label}</TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      {!isInvites && (
        <TableToolbar
          showReset={!!(list.q || list.filters.flatId || list.filters.status || list.filters.from)}
          onReset={() => list.setFilters({ q: undefined, flatId: undefined, status: undefined, from: undefined })}
          actions={
            <>
              <Tooltip content="Gate, visitor type, end date and separate approval / movement filters need backend support (see docs/MISSING_BACKEND_APIS.md).">
                <span className="inline-flex items-center gap-1 text-xs text-muted-foreground"><Info className="size-3.5" /> More filters</span>
              </Tooltip>
              <ExportButton variant="outline" size="sm" onClick={exportCsv} disabled={!active.data?.content.length}><Download /> Export page</ExportButton>
            </>
          }
        >
          <SearchInput value={list.q} onChange={list.setQ} placeholder="Search name, mobile, flat or vehicle…" />
          <div className="w-full sm:w-44">
            <FlatPicker value={list.filters.flatId} onChange={(id) => list.setFilter('flatId', id)} aria-describedby="flat-filter-hint" />
            <span id="flat-filter-hint" className="sr-only">Filter by flat</span>
          </div>
          {view === 'all' && (
            <FilterSelect label="Status" value={list.filters.status} onChange={(v) => list.setFilter('status', v)} options={optionsFrom(VISITOR_STATUS_LABELS)} />
          )}
          {view !== 'today' && (
            <Input type="date" aria-label="Requested on or after" title="Requested on or after" className="w-full sm:w-40" value={list.filters.from ?? ''} onChange={(e) => list.setFilter('from', e.target.value || undefined)} />
          )}
        </TableToolbar>
      )}
      <DataTable
        caption="Visitors"
        columns={columns}
        data={active.data?.content}
        getRowId={(v) => v.id}
        isLoading={active.isLoading}
        isFetching={active.isFetching}
        error={active.error}
        onRetry={() => active.refetch()}
        filtered={!isInvites && list.hasActiveFilters && !(Object.keys(list.filters).length === 1 && list.filters.view)}
        emptyTitle={view === 'inside' ? 'Nobody is inside right now' : view === 'pending' ? 'No visitors waiting for approval' : 'No visitors'}
        onRowClick={(v) => navigate(`/society/visitors/${v.id}`)}
        renderCard={(v) => (
          <div>
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate font-medium text-heading">{v.name}</p>
                <p className="text-xs text-muted-foreground">{v.flat.label} · {labelOf(VISITOR_TYPE_LABELS, v.type)} · {formatDateTime(v.requestedAt)}</p>
              </div>
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5"><ApprovalBadge visitor={v} /><MovementBadge visitor={v} /></div>
          </div>
        )}
        pagination={active.data && { page: active.data.number, size: active.data.size, totalElements: active.data.totalElements, totalPages: active.data.totalPages, onPageChange: list.setPage, onSizeChange: list.setSize }}
      />
    </>
  )
}
