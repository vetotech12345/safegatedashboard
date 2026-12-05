import { useQueryClient } from '@tanstack/react-query'
import { Bell, CheckCheck, LogOut, Monitor, Moon, Settings, Sun, UserRound } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { Avatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { signOut } from '@/features/auth/session'
import {
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
  useNotifications,
  useUnreadNotificationCount,
} from '@/features/notifications/hooks'
import { useAccess } from '@/hooks/useAccess'
import { useUiStore, type ThemePreference } from '@/store/uiStore'
import { cn } from '@/utils/cn'
import { formatRelative } from '@/utils/format'
import { roleLabel } from '@/utils/permissions'
import { notificationLink } from '@/features/notifications/links'

export function ThemeMenu() {
  const theme = useUiStore((s) => s.theme)
  const setTheme = useUiStore((s) => s.setTheme)
  const options: { value: ThemePreference; label: string; icon: typeof Sun }[] = [
    { value: 'light', label: 'Light', icon: Sun },
    { value: 'dark', label: 'Dark', icon: Moon },
    { value: 'system', label: 'System', icon: Monitor },
  ]
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="Change theme">
          <Sun className="dark:hidden" />
          <Moon className="hidden dark:block" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="min-w-36">
        {options.map(({ value, label, icon: Icon }) => (
          <DropdownMenuItem key={value} onSelect={() => setTheme(value)} className={cn(theme === value && 'font-semibold text-heading')}>
            <Icon /> {label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export function NotificationsMenu() {
  const [open, setOpen] = useState(false)
  const unread = useUnreadNotificationCount()
  const list = useNotifications(0, open)
  const markRead = useMarkNotificationRead()
  const markAll = useMarkAllNotificationsRead()
  const navigate = useNavigate()
  const count = unread.data ?? 0

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={count ? `Notifications, ${count} unread` : 'Notifications'} className="relative">
          <Bell />
          {count > 0 && (
            <span className="tabular absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-semibold text-white">
              {count > 99 ? '99+' : count}
            </span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-[min(22rem,calc(100vw-2rem))] p-0">
        <div className="flex items-center justify-between border-b border-border px-3 py-2.5">
          <p className="text-sm font-semibold text-heading">Notifications</p>
          <Button variant="ghost" size="sm" disabled={!count} loading={markAll.isPending} onClick={(e) => { e.preventDefault(); markAll.mutate() }}>
            <CheckCheck /> Mark all read
          </Button>
        </div>
        <div className="scrollbar-thin max-h-96 overflow-y-auto p-1">
          {list.isLoading && <p className="px-3 py-6 text-center text-sm text-muted-foreground">Loading…</p>}
          {list.isError && <p className="px-3 py-6 text-center text-sm text-muted-foreground">Couldn't load notifications.</p>}
          {list.data?.content.length === 0 && (
            <p className="px-3 py-8 text-center text-sm text-muted-foreground">You're all caught up.</p>
          )}
          {list.data?.content.map((n) => (
            <DropdownMenuItem
              key={n.id}
              className="items-start gap-3 py-2.5"
              onSelect={() => {
                if (!n.read) markRead.mutate(n.id)
                const to = notificationLink(n)
                if (to) navigate(to)
              }}
            >
              <span className={cn('mt-1.5 size-2 shrink-0 rounded-full', n.read ? 'bg-transparent' : 'bg-primary')} aria-hidden />
              <span className="min-w-0 flex-1">
                <span className={cn('block text-sm', n.read ? 'text-foreground' : 'font-medium text-heading')}>{n.title}</span>
                {n.body && <span className="block truncate text-xs text-muted-foreground">{n.body}</span>}
                <span className="mt-0.5 block text-[11px] text-muted-foreground">{formatRelative(n.createdAt)}</span>
              </span>
            </DropdownMenuItem>
          ))}
        </div>
        <div className="border-t border-border p-1">
          <DropdownMenuItem onSelect={() => navigate('/notifications')} className="justify-center text-primary">
            View all notifications
          </DropdownMenuItem>
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export function UserMenu() {
  const { user, isSuperAdmin, societyId } = useAccess()
  const qc = useQueryClient()
  const navigate = useNavigate()
  if (!user) return null
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="flex items-center gap-2.5 rounded-full p-0.5 pr-2 hover:bg-surface-muted focus-visible:ring-2 focus-visible:ring-ring sm:rounded-lg sm:pl-1"
          aria-label="Account menu"
        >
          <Avatar name={user.name} src={user.avatarUrl} size="sm" />
          <span className="hidden text-left leading-tight md:block">
            <span className="block max-w-36 truncate text-sm font-medium text-heading">{user.name || 'Administrator'}</span>
            <span className="block text-[11px] text-muted-foreground">{roleLabel(user, societyId)}</span>
          </span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-56">
        <DropdownMenuLabel className="font-normal">
          <span className="block truncate text-sm font-medium text-heading">{user.name || 'Administrator'}</span>
          <span className="block truncate text-xs">{user.email ?? `+91 ${user.mobile}`}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link to="/profile">
            <UserRound /> My profile
          </Link>
        </DropdownMenuItem>
        {societyId && (
          <DropdownMenuItem asChild>
            <Link to="/society/settings">
              <Settings /> Society settings
            </Link>
          </DropdownMenuItem>
        )}
        {isSuperAdmin && (
          <DropdownMenuItem asChild>
            <Link to="/admin/settings">
              <Settings /> Platform settings
            </Link>
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          destructive
          onSelect={async () => {
            await signOut(qc)
            navigate('/login', { replace: true })
          }}
        >
          <LogOut /> Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
