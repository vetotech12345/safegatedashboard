import { ChevronDown, ChevronsLeft, ChevronsRight, CircleParking } from 'lucide-react'
import { useState } from 'react'
import { Link, useLocation } from 'react-router'
import { Tooltip } from '@/components/ui/tooltip'
import { useAccess } from '@/hooks/useAccess'
import { useUiStore } from '@/store/uiStore'
import { cn } from '@/utils/cn'
import { Logo } from './Logo'
import { isItemActive, navAllowed, parkingNav, platformNav, societyNav, type NavItem } from './navigation'
import { SocietySwitcher } from './SocietySwitcher'

function NavLinkItem({ item, collapsed, onNavigate }: { item: NavItem; collapsed: boolean; onNavigate?: () => void }) {
  const { pathname } = useLocation()
  const active = isItemActive(item, pathname)
  const Icon = item.icon
  return (
    <li>
      <Tooltip content={item.label} side="right" disabled={!collapsed}>
        <Link
          to={item.to}
          onClick={onNavigate}
          aria-current={active ? 'page' : undefined}
          className={cn(
            'group relative flex items-center gap-2.5 rounded-xl px-2 py-1.5 text-[13.5px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
            active
              ? 'bg-primary text-white shadow-sm shadow-black/30'
              : 'text-sidebar-muted hover:bg-sidebar-active/60 hover:text-sidebar-foreground',
            collapsed && 'justify-center px-0',
          )}
        >
          <span
            aria-hidden
            className={cn(
              'flex size-7 shrink-0 items-center justify-center rounded-lg ring-1 transition-colors',
              active
                ? 'bg-white/20 text-white ring-white/25'
                : 'bg-white/[0.04] text-sidebar-muted ring-white/[0.06] group-hover:bg-primary/20 group-hover:text-red-300 group-hover:ring-primary/30',
            )}
          >
            <Icon className="size-4" strokeWidth={1.9} />
          </span>
          {!collapsed && <span className="truncate">{item.label}</span>}
          {collapsed && <span className="sr-only">{item.label}</span>}
        </Link>
      </Tooltip>
    </li>
  )
}

/** Sidebar content shared by the desktop rail and the mobile drawer. Items follow the user's permissions. */
export function SidebarContent({ collapsed = false, onNavigate }: { collapsed?: boolean; onNavigate?: () => void }) {
  const { isSuperAdmin, societyId, can } = useAccess()
  const platformItems = platformNav.items.filter((i) => navAllowed(i, can))
  const societyItems = societyNav.items.filter((i) => navAllowed(i, can))
  const parkingItems = parkingNav.items.filter((i) => navAllowed(i, can))
  const { pathname } = useLocation()
  // Parking has 13 pages, so its group folds away to keep the sidebar from scrolling.
  // It opens by itself on any parking page; the admin can also open or close it.
  const onParkingPage = pathname.startsWith('/society/parking')
  const [parkingToggled, setParkingToggled] = useState<boolean | null>(null)
  const [wasOnParkingPage, setWasOnParkingPage] = useState(onParkingPage)
  if (wasOnParkingPage !== onParkingPage) {
    // Entering or leaving the parking pages resets a manual open/close.
    setWasOnParkingPage(onParkingPage)
    setParkingToggled(null)
  }
  const parkingOpen = parkingToggled ?? onParkingPage

  return (
    <div className="flex h-full flex-col">
      <div className={cn('flex h-16 shrink-0 items-center border-b border-sidebar-border', collapsed ? 'justify-center px-2' : 'px-5')}>
        <Link to="/" onClick={onNavigate} aria-label="MyGateApp Admin home">
          <Logo inverted collapsed={collapsed} />
        </Link>
      </div>

      <nav aria-label="Main" className="scrollbar-none flex-1 overflow-y-auto px-3 py-3">
        {isSuperAdmin && platformItems.length > 0 && (
          <div className="mb-4">
            {!collapsed && <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-sidebar-muted/80">Platform</p>}
            <ul className="space-y-0.5">
              {platformItems.map((item) => (
                <NavLinkItem key={item.to} item={item} collapsed={collapsed} onNavigate={onNavigate} />
              ))}
            </ul>
          </div>
        )}

        <div>
          {!collapsed && (
            <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-sidebar-muted/80">Society</p>
          )}
          {!collapsed && (
            <div className="mb-3 px-1">
              <SocietySwitcher variant="sidebar" onSwitched={onNavigate} />
            </div>
          )}
          {societyId ? (
            <>
              <ul className="space-y-0.5">
                {societyItems.map((item) => (
                  <NavLinkItem key={item.to} item={item} collapsed={collapsed} onNavigate={onNavigate} />
                ))}
              </ul>
              {parkingItems.length > 0 && (
                <div className="mt-4" role="group" aria-label={parkingNav.title}>
                  <Tooltip content={parkingNav.title} side="right" disabled={!collapsed}>
                    <button
                      type="button"
                      onClick={() => setParkingToggled(!parkingOpen)}
                      aria-expanded={parkingOpen}
                      aria-controls="sidebar-parking"
                      className={cn(
                        'flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-sidebar-muted/80 hover:bg-sidebar-active/60 hover:text-sidebar-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                        collapsed && 'justify-center px-0',
                      )}
                    >
                      {collapsed ? (
                        <CircleParking className={cn('size-[18px]', onParkingPage && 'text-primary')} />
                      ) : (
                        <span className="flex-1 text-left">{parkingNav.title}</span>
                      )}
                      {collapsed && <span className="sr-only">{parkingNav.title}</span>}
                      <ChevronDown
                        className={cn('size-3.5 shrink-0 transition-transform', !parkingOpen && '-rotate-90', collapsed && 'hidden')}
                        aria-hidden
                      />
                    </button>
                  </Tooltip>
                  {parkingOpen && (
                    <ul id="sidebar-parking" className="mt-1 space-y-0.5">
                      {parkingItems.map((item) => (
                        <NavLinkItem key={item.to} item={item} collapsed={collapsed} onNavigate={onNavigate} />
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </>
          ) : (
            !collapsed && (
              <p className="px-3 text-xs leading-relaxed text-sidebar-muted">
                Select a society above to manage its residents, gates and operations.
              </p>
            )
          )}
        </div>
      </nav>
    </div>
  )
}

export function DesktopSidebar() {
  const collapsed = useUiStore((s) => s.sidebarCollapsed)
  const toggle = useUiStore((s) => s.toggleSidebar)
  return (
    <aside
      className={cn(
        'no-print sticky top-0 hidden h-dvh shrink-0 flex-col bg-sidebar text-sidebar-foreground transition-[width] duration-200 lg:flex',
        collapsed ? 'w-[72px]' : 'w-64',
      )}
    >
      <SidebarContent collapsed={collapsed} />
      <div className="border-t border-sidebar-border p-3">
        <button
          type="button"
          onClick={toggle}
          className={cn(
            'flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-sidebar-muted hover:bg-sidebar-active hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-primary',
            collapsed && 'justify-center px-0',
          )}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {collapsed ? <ChevronsRight className="size-4" /> : <><ChevronsLeft className="size-4" /> Collapse</>}
        </button>
      </div>
    </aside>
  )
}
