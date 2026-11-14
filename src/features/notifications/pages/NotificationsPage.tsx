import { Bell, CheckCheck } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'
import { EmptyState, ErrorState, ListSkeleton } from '@/components/feedback/States'
import { PageHeader } from '@/components/layout/PageHeader'
import { Pagination } from '@/components/tables/Pagination'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { errorMessage } from '@/services/apiError'
import { NOTIFICATION_TYPE_LABELS, labelOf } from '@/types/labels'
import { cn } from '@/utils/cn'
import { formatDateTime, formatRelative } from '@/utils/format'
import { useMarkAllNotificationsRead, useMarkNotificationRead, useNotifications, useUnreadNotificationCount } from '../hooks'
import { notificationLink } from '../links'

export function NotificationsPage() {
  const [page, setPage] = useState(0)
  const list = useNotifications(page, true)
  const unread = useUnreadNotificationCount()
  const markRead = useMarkNotificationRead()
  const markAll = useMarkAllNotificationsRead()
  const navigate = useNavigate()

  return (
    <>
      <PageHeader
        title="Notifications"
        description={unread.data ? `${unread.data} unread` : 'You are all caught up.'}
        actions={
          <Button variant="outline" disabled={!unread.data} loading={markAll.isPending} onClick={() => markAll.mutate(undefined, { onSuccess: () => toast.success('All marked as read'), onError: (e) => toast.error(errorMessage(e)) })}>
            <CheckCheck /> Mark all read
          </Button>
        }
      />
      <Card className="max-w-3xl">
        {list.isLoading ? (
          <ListSkeleton rows={6} />
        ) : list.error ? (
          <ErrorState error={list.error} onRetry={() => list.refetch()} />
        ) : !list.data?.content.length ? (
          <EmptyState icon={<Bell className="size-5" />} title="No notifications" />
        ) : (
          <>
            <ul className="divide-y divide-border">
              {list.data.content.map((n) => {
                const to = notificationLink(n)
                return (
                  <li key={n.id}>
                    <button
                      type="button"
                      onClick={() => {
                        if (!n.read) markRead.mutate(n.id)
                        if (to) navigate(to)
                      }}
                      className="flex w-full items-start gap-3 px-5 py-3.5 text-left hover:bg-surface-muted/60 focus-visible:bg-surface-muted focus-visible:outline-none"
                    >
                      <span className={cn('mt-1.5 size-2 shrink-0 rounded-full', n.read ? 'bg-transparent' : 'bg-primary')} aria-label={n.read ? undefined : 'Unread'} />
                      <span className="min-w-0 flex-1">
                        <span className={cn('block text-sm', n.read ? 'text-foreground' : 'font-semibold text-heading')}>{n.title}</span>
                        {n.body && <span className="mt-0.5 block text-sm text-muted-foreground">{n.body}</span>}
                        <span className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                          <Badge>{labelOf(NOTIFICATION_TYPE_LABELS, n.type)}</Badge>
                          <time dateTime={n.createdAt} title={formatDateTime(n.createdAt)}>{formatRelative(n.createdAt)}</time>
                        </span>
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
            <Pagination page={list.data.number} size={list.data.size} totalElements={list.data.totalElements} totalPages={list.data.totalPages} onPageChange={setPage} />
          </>
        )}
      </Card>
    </>
  )
}
