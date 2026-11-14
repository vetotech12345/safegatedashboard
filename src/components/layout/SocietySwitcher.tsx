import { useQueryClient } from '@tanstack/react-query'
import { Building2, Check, ChevronsUpDown, LogOut, Search } from 'lucide-react'
import { Popover } from 'radix-ui'
import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { useSocieties } from '@/features/societies/hooks'
import { useAccess } from '@/hooks/useAccess'
import { useDebounce } from '@/hooks/useDebounce'
import { useSocietyStore } from '@/store/societyStore'
import { cn } from '@/utils/cn'

interface Option {
  id: string
  name: string
  hint?: string
  inactive?: boolean
}

/** After switching, stay in the same section but leave detail pages (their ids belong to the old society). */
function sectionRoot(pathname: string) {
  const parts = pathname.split('/').filter(Boolean)
  if (parts[0] === 'society' && parts[1]) return `/society/${parts[1]}`
  return '/society/dashboard'
}

/**
 * Authorised society selection. Society admins choose among their memberships from /users/me;
 * super admins search all societies. The choice is sent as X-Society-Id and the backend
 * re-checks it on every request.
 */
export function SocietySwitcher({ variant = 'header', onSwitched }: { variant?: 'header' | 'sidebar'; onSwitched?: () => void }) {
  const { isSuperAdmin, adminSocieties, societyId, societyName } = useAccess()
  const selectSociety = useSocietyStore((s) => s.selectSociety)
  const clearSociety = useSocietyStore((s) => s.clearSociety)
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const qc = useQueryClient()
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')
  const q = useDebounce(search, 300)

  const societies = useSocieties({ q: q || undefined, size: 20, sort: 'name,asc' }, isSuperAdmin && open)

  const options: Option[] = isSuperAdmin
    ? (societies.data?.content ?? []).map((s) => ({ id: s.id, name: s.name, hint: `${s.code} · ${s.city}`, inactive: s.status === 'INACTIVE' }))
    : adminSocieties
        .filter((m) => !q || m.societyName.toLowerCase().includes(q.toLowerCase()))
        .map((m) => ({ id: m.societyId, name: m.societyName }))

  const canSwitch = isSuperAdmin || adminSocieties.length > 1

  const choose = (option: Option) => {
    setOpen(false)
    setSearch('')
    if (option.id === societyId) return
    selectSociety(option.id, option.name)
    toast.success(`Switched to ${option.name}`)
    navigate(pathname.startsWith('/society') ? sectionRoot(pathname) : '/society/dashboard')
    onSwitched?.()
  }

  const exit = () => {
    setOpen(false)
    clearSociety()
    qc.removeQueries({ predicate: (query) => query.queryKey[0] !== 'societies' && query.queryKey[0] !== 'platform' })
    navigate('/admin/dashboard')
    onSwitched?.()
  }

  const dark = variant === 'sidebar'
  const label = societyName ?? (isSuperAdmin ? 'Select a society' : 'No society assigned')

  if (!canSwitch) {
    return (
      <div
        className={cn(
          'flex min-w-0 items-center gap-2 rounded-lg px-3 py-2 text-sm',
          dark ? 'bg-sidebar-active/60 text-sidebar-foreground' : 'text-heading',
        )}
      >
        <Building2 className={cn('size-4 shrink-0', dark ? 'text-cyan-300' : 'text-primary')} />
        <span className="truncate font-medium">{label}</span>
      </div>
    )
  }

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <button
          type="button"
          aria-label={`Society: ${label}. Change society`}
          className={cn(
            'flex w-full min-w-0 items-center gap-2 rounded-lg border px-3 py-2 text-left text-sm transition-colors focus-visible:ring-2 focus-visible:ring-primary',
            dark
              ? 'border-sidebar-border bg-sidebar-active/60 text-sidebar-foreground hover:bg-sidebar-active'
              : 'border-border bg-surface text-heading hover:bg-surface-muted',
          )}
        >
          <Building2 className={cn('size-4 shrink-0', dark ? 'text-cyan-300' : 'text-primary')} />
          <span className={cn('flex-1 truncate font-medium', !societyId && 'opacity-80')}>{label}</span>
          <ChevronsUpDown className="size-3.5 shrink-0 opacity-60" />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="start"
          sideOffset={6}
          className="z-50 w-[min(20rem,calc(100vw-2rem))] rounded-xl border border-border bg-surface p-2 shadow-xl data-[state=open]:animate-zoom-in"
        >
          <div className="relative mb-2">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              autoFocus
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Find a society…"
              aria-label="Find a society"
              className="pl-8"
            />
          </div>
          <ul role="listbox" aria-label="Societies" className="scrollbar-thin max-h-72 overflow-y-auto">
            {isSuperAdmin && societies.isLoading && <li className="px-3 py-2 text-sm text-muted-foreground">Loading…</li>}
            {!societies.isLoading && options.length === 0 && (
              <li className="px-3 py-2 text-sm text-muted-foreground">No societies found.</li>
            )}
            {options.map((option) => (
              <li key={option.id}>
                <button
                  type="button"
                  role="option"
                  aria-selected={option.id === societyId}
                  onClick={() => choose(option)}
                  className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm hover:bg-surface-muted focus-visible:bg-surface-muted focus-visible:outline-none"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium text-heading">{option.name}</span>
                    {option.hint && <span className="block truncate text-xs text-muted-foreground">{option.hint}</span>}
                  </span>
                  {option.inactive && <Badge tone="neutral">Inactive</Badge>}
                  {option.id === societyId && <Check className="size-4 text-primary" />}
                </button>
              </li>
            ))}
          </ul>
          {isSuperAdmin && societyId && (
            <button
              type="button"
              onClick={exit}
              className="mt-1 flex w-full items-center gap-2 border-t border-border px-2.5 pb-1 pt-2.5 text-left text-sm text-muted-foreground hover:text-heading"
            >
              <LogOut className="size-4" /> Leave society view
            </button>
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}
