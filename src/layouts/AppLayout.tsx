import { useEffect, useRef, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { Header } from './Header'
import { MobileDrawer, Sidebar, useSignOut } from './Sidebar'
import { BottomNav } from './BottomNav'

/**
 * Authenticated application shell.
 * Desktop: persistent collapsible sidebar. Mobile: drawer + bottom nav.
 */
export function AppLayout() {
  const [collapsed, setCollapsed] = useState(false)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const signOut = useSignOut()
  const location = useLocation()
  const mainRef = useRef<HTMLElement | null>(null)

  // Scroll back to top on navigation (the main region owns scrolling).
  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0 })
  }, [location.pathname])

  return (
    <div className="luna-stars flex h-dvh overflow-hidden bg-ink-950">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[100] focus:rounded-lg focus:bg-brand-500 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-ink-950"
      >
        Skip to content
      </a>

      <Sidebar
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed((v) => !v)}
        onSignOut={() => void signOut()}
      />
      <MobileDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        onSignOut={() => void signOut()}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <Header onOpenMobileNav={() => setDrawerOpen(true)} />
        <main
          id="main-content"
          ref={mainRef}
          className="min-h-0 flex-1 overflow-y-auto px-4 pb-24 pt-6 sm:px-6 lg:pb-10"
        >
          <div className="page-enter mx-auto w-full max-w-6xl">
            <Outlet />
          </div>
        </main>
        <BottomNav />
      </div>
    </div>
  )
}
