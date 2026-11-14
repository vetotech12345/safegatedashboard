import { CornerDownLeft, Search } from 'lucide-react'
import { Dialog as D } from 'radix-ui'
import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { useAccess } from '@/hooks/useAccess'
import { cn } from '@/utils/cn'
import { accountNav, parkingNav, platformNav, societyNav, type NavItem } from './navigation'

interface Command {
  id: string
  label: string
  hint: string
  to: string
  icon: NavItem['icon']
}

/**
 * Quick navigation (Ctrl/⌘ K). Searching people hands the text to the authorised list page
 * (residents, visitors, …) instead of showing personal data in a global dropdown.
 */
export function GlobalSearch() {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const navigate = useNavigate()
  const { can, societyId, isSuperAdmin } = useAccess()

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setOpen((o) => !o)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const commands = useMemo<Command[]>(() => {
    const q = query.trim().toLowerCase()
    const pages: NavItem[] = [
      ...(isSuperAdmin ? platformNav.items : []),
      ...(societyId ? societyNav.items : []),
      ...(societyId ? parkingNav.items : []),
      ...accountNav,
    ].filter((i) => !i.permission || can(i.permission))
    const pageHits = pages
      .filter((i) => !q || i.label.toLowerCase().includes(q) || i.keywords?.includes(q))
      .map((i) => ({ id: `page:${i.to}`, label: i.label, hint: 'Go to page', to: i.to, icon: i.icon }))

    const searches: Command[] = []
    if (q && societyId) {
      const text = encodeURIComponent(query.trim())
      const add = (permission: Parameters<typeof can>[0], label: string, to: string, icon: NavItem['icon']) => {
        if (can(permission)) searches.push({ id: `search:${to}`, label: `${label} matching “${query.trim()}”`, hint: 'Search', to: `${to}?q=${text}`, icon })
      }
      const icon = (to: string) => societyNav.items.find((i) => i.to === to)!.icon
      add('RESIDENT_VIEW', 'Residents', '/society/residents', icon('/society/residents'))
      add('VISITOR_LOG_VIEW', 'Visitors', '/society/visitors', icon('/society/visitors'))
      add('STRUCTURE_MANAGE', 'Flats', '/society/flats', icon('/society/towers'))
      add('COMPLAINT_MANAGE', 'Complaints', '/society/complaints', icon('/society/complaints'))
      add('STAFF_VIEW', 'Domestic help', '/society/domestic-help', icon('/society/domestic-help'))
      const parkingIcon = (to: string) => parkingNav.items.find((i) => i.to === to)!.icon
      add('VEHICLE_MANAGE', 'Vehicles', '/society/parking/vehicles', parkingIcon('/society/parking/vehicles'))
      add('PARKING_LOG_VIEW', 'Vehicle entries', '/society/parking/sessions', parkingIcon('/society/parking/sessions'))
    }
    if (q && isSuperAdmin) {
      searches.push({
        id: 'search:societies',
        label: `Societies matching “${query.trim()}”`,
        hint: 'Search',
        to: `/admin/societies?q=${encodeURIComponent(query.trim())}`,
        icon: platformNav.items[1].icon,
      })
    }
    return [...pageHits.slice(0, 8), ...searches]
  }, [query, can, societyId, isSuperAdmin])

  const run = (command: Command | undefined) => {
    if (!command) return
    setOpen(false)
    setQuery('')
    navigate(command.to)
  }

  return (
    <D.Root open={open} onOpenChange={(o) => { setOpen(o); if (!o) setQuery('') }}>
      <D.Trigger asChild>
        <button
          type="button"
          className="flex h-9 items-center gap-2 rounded-lg border border-border bg-surface px-3 text-sm text-muted-foreground shadow-xs hover:bg-surface-muted focus-visible:ring-2 focus-visible:ring-ring max-sm:size-9 max-sm:justify-center max-sm:px-0 sm:w-56 lg:w-72"
          aria-label="Search pages and records"
        >
          <Search className="size-4 shrink-0" />
          <span className="hidden flex-1 text-left sm:inline">Search…</span>
          <kbd className="hidden rounded border border-border bg-surface-muted px-1.5 font-sans text-[11px] lg:inline">Ctrl K</kbd>
        </button>
      </D.Trigger>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-50 bg-slate-950/50 data-[state=open]:animate-fade-in" />
        <D.Content className="fixed left-1/2 top-[12vh] z-50 w-[min(36rem,calc(100vw-2rem))] -translate-x-1/2 overflow-hidden rounded-xl border border-border bg-surface shadow-2xl data-[state=open]:animate-zoom-in">
          <D.Title className="sr-only">Search</D.Title>
          <D.Description className="sr-only">Jump to a page or search records you have access to.</D.Description>
          <div className="flex items-center gap-2 border-b border-border px-4">
            <Search className="size-4 text-muted-foreground" />
            <input
              autoFocus
              value={query}
              onChange={(e) => { setQuery(e.target.value); setActive(0) }}
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(a + 1, commands.length - 1)) }
                if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)) }
                if (e.key === 'Enter') { e.preventDefault(); run(commands[active]) }
              }}
              placeholder="Search pages, residents, visitors, flats…"
              aria-label="Search"
              aria-controls="global-search-results"
              aria-activedescendant={commands[active] ? `cmd-${active}` : undefined}
              className="h-12 flex-1 bg-transparent text-sm text-heading outline-none placeholder:text-muted-foreground"
            />
          </div>
          <ul id="global-search-results" role="listbox" className="scrollbar-thin max-h-80 overflow-y-auto p-2">
            {commands.length === 0 && <li className="px-3 py-6 text-center text-sm text-muted-foreground">No matches.</li>}
            {commands.map((c, i) => {
              const Icon = c.icon
              return (
                <li key={c.id} id={`cmd-${i}`} role="option" aria-selected={i === active}>
                  <button
                    type="button"
                    onMouseEnter={() => setActive(i)}
                    onClick={() => run(c)}
                    className={cn('flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm', i === active ? 'bg-surface-muted text-heading' : 'text-foreground')}
                  >
                    <Icon className="size-4 text-muted-foreground" />
                    <span className="flex-1 truncate">{c.label}</span>
                    <span className="text-xs text-muted-foreground">{c.hint}</span>
                    {i === active && <CornerDownLeft className="size-3.5 text-muted-foreground" />}
                  </button>
                </li>
              )
            })}
          </ul>
        </D.Content>
      </D.Portal>
    </D.Root>
  )
}
