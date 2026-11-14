import { ChevronsLeft, ChevronsRight } from 'lucide-react'
import { Link, useLocation } from 'react-router'
import { Tooltip } from '@/components/ui/tooltip'
import { useAccess } from '@/hooks/useAccess'
import { useUiStore } from '@/store/uiStore'
import { cn } from '@/utils/cn'
import { Logo } from './Logo'
import { isItemActive, parkingNav, platformNav, societyNav, type NavItem } from './navigation'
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
            'group relative flex items-center gap-3 rounded-lg px-3 py-2 text-[13.5px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
            active
              ? 'bg-sidebar-active text-white'
              : 'text-sidebar-muted hover:bg-sidebar-active/60 hover:text-sidebar-foreground',
            collapsed && 'justify-center px-0',
          )}
        >
          {active && <span className="absolute inset-y-1.5 left-0 w-0.5 rounded-full bg-cyan-400" aria-hidden />}
          <Icon className={cn('size-[18px] shrink-0', active ? 'text-cyan-300' : 'text-sidebar-muted group-hover:text-sidebar-foreground')} />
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
  const platformItems = platformNav.items.filter((i) => !i.permission || can(i.permission))
  const societyItems = societyNav.items.filter((i) => !i.permission || can(i.permission))
  const parkingItems = parkingNav.items.filter((i) => !i.permission || can(i.permission))

  return (
    <div className="flex h-full flex-col">
      <div className={cn('flex h-16 shrink-0 items-center border-b border-sidebar-border', collapsed ? 'justify-center px-2' : 'px-5')}>
        <Link to="/" onClick={onNavigate} aria-label="MyGateApp Admin home">
          <Logo inverted collapsed={collapsed} />
        </Link>
      </div>

      <nav aria-label="Main" className="scrollbar-thin flex-1 overflow-y-auto px-3 py-4">
        {isSuperAdmin && platformItems.length > 0 && (
          <div className="mb-5">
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
                <div className="mt-5" role="group" aria-label={parkingNav.title}>
                  {collapsed ? (
                    <div className="mx-3 mb-2 border-t border-sidebar-border" aria-hidden />
                  ) : (
                    <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-sidebar-muted/80">{parkingNav.title}</p>
                  )}
                  <ul className="space-y-0.5">
                    {parkingItems.map((item) => (
                      <NavLinkItem key={item.to} item={item} collapsed={collapsed} onNavigate={onNavigate} />
                    ))}
                  </ul>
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
