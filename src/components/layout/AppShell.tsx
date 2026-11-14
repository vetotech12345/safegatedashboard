import { Menu } from 'lucide-react'
import { Dialog as D } from 'radix-ui'
import { Suspense, useEffect } from 'react'
import { Outlet, useLocation } from 'react-router'
import { PageSkeleton } from '@/components/feedback/States'
import { Button } from '@/components/ui/button'
import { SheetContent } from '@/components/ui/dialog'
import { useUiStore } from '@/store/uiStore'
import { Breadcrumbs } from './Breadcrumbs'
import { GlobalSearch } from './GlobalSearch'
import { NotificationsMenu, ThemeMenu, UserMenu } from './HeaderMenus'
import { MockModeBadge } from './MockModeBadge'
import { DesktopSidebar, SidebarContent } from './Sidebar'
import { SocietySwitcher } from './SocietySwitcher'

function Header() {
  const setMobileNavOpen = useUiStore((s) => s.setMobileNavOpen)
  return (
    <header className="no-print sticky top-0 z-30 flex h-16 shrink-0 items-center gap-2 border-b border-border bg-surface/90 px-4 backdrop-blur supports-[backdrop-filter]:bg-surface/75 sm:gap-3 sm:px-6">
      <Button variant="ghost" size="icon" className="-ml-2 lg:hidden" onClick={() => setMobileNavOpen(true)} aria-label="Open navigation">
        <Menu />
      </Button>
      <div className="hidden min-w-0 flex-1 md:block">
        <Breadcrumbs />
      </div>
      <div className="flex-1 md:hidden" />
      <div className="flex items-center gap-1 sm:gap-2">
        <GlobalSearch />
        <div className="hidden w-56 xl:block">
          <SocietySwitcher />
        </div>
        <span className="hidden sm:inline-flex">
          <MockModeBadge compact />
        </span>
        <ThemeMenu />
        <NotificationsMenu />
        <UserMenu />
      </div>
    </header>
  )
}

function MobileNav() {
  const open = useUiStore((s) => s.mobileNavOpen)
  const setOpen = useUiStore((s) => s.setMobileNavOpen)
  const { pathname } = useLocation()
  useEffect(() => {
    setOpen(false)
  }, [pathname, setOpen])
  return (
    <D.Root open={open} onOpenChange={setOpen}>
      <SheetContent title="Navigation" side="left" className="w-[min(18rem,85vw)] border-sidebar-border bg-sidebar text-sidebar-foreground">
        <SidebarContent onNavigate={() => setOpen(false)} />
      </SheetContent>
    </D.Root>
  )
}

export function AppShell() {
  return (
    <div className="flex min-h-dvh">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-white"
      >
        Skip to content
      </a>
      <DesktopSidebar />
      <MobileNav />
      <div className="flex min-w-0 flex-1 flex-col">
        <Header />
        <main id="main" className="print-full mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <Suspense fallback={<PageSkeleton />}>
            <Outlet />
          </Suspense>
        </main>
      </div>
    </div>
  )
}
