import { Ban, Lock } from 'lucide-react'
import { useCallback, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/feedback/ConfirmDialog'
import { InlineAlert } from '@/components/feedback/States'
import { StatusBadge } from '@/components/feedback/StatusBadge'
import { PageHeader } from '@/components/layout/PageHeader'
import { columnHelper, type Columns } from '@/components/tables/columns'
import { DataTable } from '@/components/tables/DataTable'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useAccess } from '@/hooks/useAccess'
import { useListParams } from '@/hooks/useListParams'
import { errorMessage } from '@/services/apiError'
import { labelOf } from '@/types/labels'
import { formatDateTime } from '@/utils/format'
import { CommunityDrawer } from '../components/CommunityDrawer'
import { useCancelEvent, useClosePoll, useCommunityList } from '../hooks'
import { COMMUNITY_STATUS_LABELS, COMMUNITY_VIEWS, EVENT_CATEGORY_LABELS } from '../labels'
import { itemStatus, totalVotes } from '../model'
import type { CommunityItem, CommunityView, Poll, SocietyEvent } from '../types'

const col = columnHelper<CommunityItem>()
const isView = (v: string | undefined): v is CommunityView => COMMUNITY_VIEWS.some((x) => x.id === v)

function itemTitle(item: CommunityItem) {
  return item.kind === 'poll' ? item.poll.question : item.event.title
}

export function CommunityPage() {
  const { can } = useAccess()
  const canModerate = can('COMMUNITY_MODERATE')
  const list = useListParams()
  const view: CommunityView = isView(list.filters.view) ? list.filters.view : 'ALL'
  const query = useCommunityList(view, list.page, list.size)
  const closePoll = useClosePoll()
  const cancelEvent = useCancelEvent()
  const [selected, setSelected] = useState<CommunityItem | null>(null)
  const [closing, setClosing] = useState<Poll | null>(null)
  const [cancelling, setCancelling] = useState<SocietyEvent | null>(null)

  const data = query.data
  const rows = data?.clientPaged ? data.items.slice(list.page * list.size, (list.page + 1) * list.size) : data?.items

  // Shared by the table's last column and the phone cards, so moderation works on every screen size.
  const renderActions = useCallback(
    (item: CommunityItem) => {
      if (!canModerate) return null
      const status = itemStatus(item)
      if (item.kind === 'poll' && status === 'OPEN') {
        return (
          <Button size="sm" variant="outline" onClick={() => setClosing(item.poll)} aria-label={`Close poll early: ${item.poll.question}`}>
            <Lock /> Close early
          </Button>
        )
      }
      if (item.kind === 'event' && status === 'UPCOMING') {
        return (
          <Button size="sm" variant="outline" onClick={() => setCancelling(item.event)} aria-label={`Cancel event: ${item.event.title}`}>
            <Ban /> Cancel
          </Button>
        )
      }
      return null
    },
    [canModerate],
  )

  const columns = useMemo<Columns<CommunityItem>>(
    () => [
      col.display({ id: 'type', header: 'Type', cell: ({ row }) => <Badge tone={row.original.kind === 'poll' ? 'accent' : 'primary'}>{row.original.kind === 'poll' ? 'Poll' : 'Event'}</Badge> }),
      col.display({
        id: 'item',
        header: 'Poll / event',
        cell: ({ row }) => {
          const item = row.original
          return (
            <div className="min-w-0 max-w-md">
              <p className="truncate font-medium text-heading">{itemTitle(item)}</p>
              <p className="text-xs text-muted-foreground">
                {item.kind === 'poll' ? `by ${item.poll.createdBy.name}` : `${labelOf(EVENT_CATEGORY_LABELS, item.event.category)} · ${item.event.venue} · by ${item.event.organizer.name}`}
              </p>
            </div>
          )
        },
      }),
      col.display({
        id: 'when',
        header: 'When',
        cell: ({ row }) => {
          const item = row.original
          if (item.kind === 'poll') return <span className="text-xs">{item.poll.closedEarlyAt ? `Closed ${formatDateTime(item.poll.closedEarlyAt)}` : `${item.scope === 'OPEN' ? 'Closes' : 'Closed'} ${formatDateTime(item.poll.closesAt)}`}</span>
          return <span className="text-xs">{formatDateTime(item.event.startsAt)}</span>
        },
      }),
      col.display({ id: 'status', header: 'Status', cell: ({ row }) => <StatusBadge status={itemStatus(row.original)} labels={COMMUNITY_STATUS_LABELS} /> }),
      col.display({
        id: 'engagement',
        header: 'Votes / RSVPs',
        cell: ({ row }) => {
          const item = row.original
          if (item.kind === 'event') {
            return <span className="text-sm">{item.event.goingCount} going <span className="text-xs text-muted-foreground">({item.event.rsvpCount} RSVPs)</span></span>
          }
          return (
            <div className="text-xs">
              <p className="font-medium text-heading">{totalVotes(item.poll)} votes</p>
              <p className="text-muted-foreground">{item.poll.options.map((o) => `${o.text} ${o.votes}`).join(' · ')}</p>
            </div>
          )
        },
      }),
      col.display({
        id: 'actions',
        header: () => <span className="sr-only">Actions</span>,
        // stopPropagation: the row itself opens the detail drawer.
        cell: ({ row }) => <div className="flex justify-end" onClick={(e) => e.stopPropagation()}>{renderActions(row.original)}</div>,
      }),
    ],
    [renderActions],
  )

  const pagination = data && {
    page: list.page,
    size: list.size,
    totalElements: data.totalElements,
    totalPages: data.clientPaged ? Math.max(1, Math.ceil(data.items.length / list.size)) : data.totalPages,
    onPageChange: list.setPage,
    onSizeChange: list.setSize,
  }

  return (
    <>
      <PageHeader title="Polls & events" description="Polls and events residents create in the app. Close a poll early or cancel an event when it breaks society rules." />
      <Tabs value={view} onValueChange={(v) => list.setFilters({ view: v === 'ALL' ? undefined : v })}>
        <TabsList className="mb-4">
          {COMMUNITY_VIEWS.map((v) => (
            <TabsTrigger key={v.id} value={v.id}>{v.label}</TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      {view === 'ALL' && data && (
        <InlineAlert tone={data.complete ? 'info' : 'warning'} className="mb-4">
          {data.complete
            ? 'This view combines four lists from the server and pages them in the browser.'
            : `Only the first ${data.items.length} items could be loaded. Use the other tabs to see everything.`}
        </InlineAlert>
      )}
      <DataTable
        caption="Polls and events"
        columns={columns}
        data={rows}
        getRowId={(item) => item.id}
        isLoading={query.isLoading}
        isFetching={query.isFetching}
        error={query.error}
        onRetry={() => query.refetch()}
        emptyTitle={view === 'ALL' ? 'No polls or events yet' : `No ${COMMUNITY_VIEWS.find((v) => v.id === view)?.label.toLowerCase() ?? 'items'}`}
        emptyDescription="Residents create polls and events in the mobile app."
        onRowClick={setSelected}
        pagination={pagination}
        renderCard={(item) => (
          <div>
            <div className="flex items-start justify-between gap-2">
              <p className="min-w-0 truncate font-medium text-heading">{itemTitle(item)}</p>
              <StatusBadge status={itemStatus(item)} labels={COMMUNITY_STATUS_LABELS} />
            </div>
            <p className="text-xs text-muted-foreground">
              {item.kind === 'poll' ? `Poll · ${totalVotes(item.poll)} votes` : `Event · ${item.event.goingCount} going · ${formatDateTime(item.event.startsAt)}`}
            </p>
            {renderActions(item) && <div className="mt-2">{renderActions(item)}</div>}
          </div>
        )}
      />
      <CommunityDrawer item={selected} onOpenChange={(open) => !open && setSelected(null)} />
      <ConfirmDialog
        open={!!closing}
        onOpenChange={(open) => !open && setClosing(null)}
        title="Close this poll now?"
        description={closing ? `“${closing.question}” stops taking votes and the current results become final.` : undefined}
        confirmLabel="Close poll"
        destructive
        onConfirm={() => {
          if (!closing) return
          const poll = closing
          setClosing(null)
          closePoll.mutate(poll.id, { onSuccess: () => toast.success('Poll closed'), onError: (e) => toast.error(errorMessage(e)) })
        }}
      />
      <ConfirmDialog
        open={!!cancelling}
        onOpenChange={(open) => !open && setCancelling(null)}
        title="Cancel this event?"
        description={cancelling ? `Everyone who RSVP'd to “${cancelling.title}” is told it is cancelled, with your reason.` : undefined}
        confirmLabel="Cancel event"
        destructive
        reasonLabel="Reason (shown to residents)"
        reasonRequired
        loading={cancelEvent.isPending}
        onConfirm={(reason) => {
          if (!cancelling) return
          const event = cancelling
          cancelEvent.mutate(
            { id: event.id, body: { reason } },
            { onSuccess: () => { setCancelling(null); toast.success('Event cancelled') }, onError: (e) => toast.error(errorMessage(e)) },
          )
        }}
      />
    </>
  )
}
