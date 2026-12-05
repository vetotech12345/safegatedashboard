import { AlertCircle, Paperclip, Plus } from 'lucide-react'
import { useMemo } from 'react'
import { Link, useNavigate } from 'react-router'
import { StatusBadge } from '@/components/feedback/StatusBadge'
import { PageHeader } from '@/components/layout/PageHeader'
import { columnHelper, type Columns } from '@/components/tables/columns'
import { DataTable } from '@/components/tables/DataTable'
import { FilterSelect, TableToolbar } from '@/components/tables/TableToolbar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useAccess } from '@/hooks/useAccess'
import { useListParams } from '@/hooks/useListParams'
import { NOTICE_CATEGORY_LABELS, labelOf, optionsFrom } from '@/types/labels'
import { formatDateTime, formatRelative } from '@/utils/format'
import { useNotices } from '../hooks'
import type { Notice, NoticeCategory } from '../types'

const col = columnHelper<Notice>()

export function NoticesPage() {
  const list = useListParams()
  const canCreate = useAccess().can('NOTICE_CREATE')
  const navigate = useNavigate()
  const notices = useNotices({ includeDrafts: true, category: list.filters.category as NoticeCategory | undefined, page: list.page, size: list.size })

  const columns = useMemo<Columns<Notice>>(
    () => [
      col.accessor('title', {
        header: 'Notice',
        cell: ({ row }) => (
          <div className="min-w-0 max-w-lg">
            <Link to={`/society/notices/${row.original.id}`} className="flex items-center gap-1.5 font-medium text-heading hover:underline">
              {row.original.important && <AlertCircle className="size-4 shrink-0 text-danger" aria-label="Important" />}
              <span className="truncate">{row.original.title}</span>
            </Link>
            <span className="line-clamp-1 text-xs text-muted-foreground">{row.original.body}</span>
          </div>
        ),
      }),
      col.accessor('category', { header: 'Category', cell: ({ getValue }) => <Badge>{labelOf(NOTICE_CATEGORY_LABELS, getValue())}</Badge> }),
      col.accessor('audience', { header: 'Audience', meta: { hideOnTablet: true } }),
      col.accessor('status', { header: 'Status', cell: ({ getValue }) => <StatusBadge status={getValue()} labels={{ DRAFT: 'Draft', PUBLISHED: 'Published' }} /> }),
      col.display({
        id: 'when',
        header: 'Published',
        cell: ({ row }) =>
          row.original.publishedAt ? (
            <span className="text-xs">{formatDateTime(row.original.publishedAt)}</span>
          ) : (
            <span className="text-xs text-muted-foreground">Edited {formatRelative(row.original.updatedAt)}</span>
          ),
      }),
      col.display({
        id: 'files',
        header: () => <span className="sr-only">Attachments</span>,
        meta: { hideOnTablet: true },
        cell: ({ row }) => (row.original.attachments.length ? <span className="inline-flex items-center gap-1 text-xs text-muted-foreground"><Paperclip className="size-3.5" /> {row.original.attachments.length}</span> : null),
      }),
    ],
    [],
  )

  return (
    <>
      <PageHeader
        title="Notices"
        description="Announcements for residents and guards. Published notices appear in the mobile app."
        actions={canCreate && <Button asChild><Link to="/society/notices/new"><Plus /> New notice</Link></Button>}
      />
      <TableToolbar showReset={!!list.filters.category} onReset={list.resetFilters}>
        <FilterSelect label="Category" value={list.filters.category} onChange={(v) => list.setFilter('category', v)} options={optionsFrom(NOTICE_CATEGORY_LABELS)} />
      </TableToolbar>
      <DataTable
        caption="Notices"
        columns={columns}
        data={notices.data?.content}
        getRowId={(n) => n.id}
        isLoading={notices.isLoading}
        isFetching={notices.isFetching}
        error={notices.error}
        onRetry={() => notices.refetch()}
        filtered={!!list.filters.category}
        emptyTitle="No notices yet"
        emptyDescription="Create a notice to inform residents about maintenance, events or rules."
        emptyAction={canCreate ? <Button asChild><Link to="/society/notices/new"><Plus /> New notice</Link></Button> : undefined}
        onRowClick={(n) => navigate(`/society/notices/${n.id}`)}
        renderCard={(n) => (
          <div>
            <div className="flex items-start justify-between gap-2">
              <p className="flex min-w-0 items-center gap-1.5 font-medium text-heading">
                {n.important && <AlertCircle className="size-4 shrink-0 text-danger" aria-label="Important" />}
                <span className="truncate">{n.title}</span>
              </p>
              <StatusBadge status={n.status} labels={{ DRAFT: 'Draft', PUBLISHED: 'Published' }} />
            </div>
            <p className="text-xs text-muted-foreground">{labelOf(NOTICE_CATEGORY_LABELS, n.category)} · {n.audience} · {n.publishedAt ? formatRelative(n.publishedAt) : 'Draft'}</p>
          </div>
        )}
        pagination={notices.data && { page: notices.data.number, size: notices.data.size, totalElements: notices.data.totalElements, totalPages: notices.data.totalPages, onPageChange: list.setPage, onSizeChange: list.setSize }}
      />
    </>
  )
}
