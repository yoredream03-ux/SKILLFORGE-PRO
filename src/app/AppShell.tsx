import { useEffect, useRef, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { Sidebar } from '@/app/Sidebar'
import { StorageBanner } from '@/app/StorageBanner'
import { Topbar } from '@/app/Topbar'
import { PointerGlow } from '@/components/motion/PointerGlow'
import { useLocalStorage } from '@/hooks/useLocalStorage'
import { useI18n } from '@/hooks/useI18n'
import { STORAGE_PREFIX } from '@/lib/env'
import { cn } from '@/lib/utils'

const COLLAPSE_KEY = `${STORAGE_PREFIX}sidebar-collapsed`

const FOCUSABLE =
  'a[href]:not([tabindex="-1"]), button:not([disabled]):not([tabindex="-1"]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'

export function AppShell() {
  const { t } = useI18n()
  const { pathname } = useLocation()
  const [collapsed, setCollapsed] = useLocalStorage<boolean>(COLLAPSE_KEY, false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const drawerRef = useRef<HTMLDivElement>(null)
  const mainRef = useRef<HTMLElement>(null)
  const previousPathname = useRef(pathname)

  // Close the drawer and reset scroll/focus on client-side navigation.
  useEffect(() => {
    setMobileOpen(false)
    if (previousPathname.current === pathname) return
    previousPathname.current = pathname

    if (document.scrollingElement) document.scrollingElement.scrollTop = 0
    const frame = window.requestAnimationFrame(() => {
      mainRef.current?.focus({ preventScroll: true })
    })
    return () => window.cancelAnimationFrame(frame)
  }, [pathname])

  // Scroll lock, Escape handling and initial focus for the mobile drawer.
  useEffect(() => {
    if (!mobileOpen) return

    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const focusables = () =>
      Array.from(drawerRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setMobileOpen(false)
        return
      }

      if (event.key !== 'Tab') return
      const nodes = focusables()
      if (nodes.length === 0) {
        event.preventDefault()
        return
      }

      const first = nodes[0]
      const last = nodes[nodes.length - 1]
      const active = document.activeElement
      const insideDrawer = active instanceof Node && drawerRef.current?.contains(active)

      if (event.shiftKey && (active === first || !insideDrawer)) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && (active === last || !insideDrawer)) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    const frame = window.requestAnimationFrame(() => {
      drawerRef.current?.querySelector<HTMLElement>('a, button')?.focus()
    })

    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      document.body.style.overflow = previousOverflow
      window.cancelAnimationFrame(frame)
      previouslyFocused?.focus()
    }
  }, [mobileOpen])

  return (
    <div className="relative min-h-dvh">
      <div className="ambient-canvas pointer-events-none fixed inset-0 -z-10" aria-hidden="true" />
      <div className="grid-lines pointer-events-none fixed inset-0 -z-10 opacity-40" aria-hidden="true" />
      <PointerGlow />

      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-[100] focus:rounded-full focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-primary-foreground"
      >
        {t('common.skipToContent')}
      </a>

      <Sidebar
        collapsed={collapsed}
        onToggleCollapsed={() => setCollapsed((value) => !value)}
      />

      <div
        inert={mobileOpen || undefined}
        className={cn(
          'flex min-h-dvh flex-col transition-[padding] duration-300',
          collapsed ? 'lg:ps-[6.75rem]' : 'lg:ps-[19.75rem]',
        )}
      >
        <Topbar onOpenMobile={() => setMobileOpen(true)} />

        <StorageBanner />

        <main ref={mainRef} id="main-content" tabIndex={-1} className="flex-1">
          <Outlet />
        </main>
      </div>

      {mobileOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            tabIndex={-1}
            aria-label={t('nav.closeMenu')}
            onClick={() => setMobileOpen(false)}
            className="absolute inset-0 animate-fade-in bg-background/70 backdrop-blur-none sm:backdrop-blur-sm"
          />
          <div
            ref={drawerRef}
            role="dialog"
            aria-modal="true"
            aria-label={t('nav.sidebarLabel')}
            className="drawer-panel absolute inset-y-0 start-0 w-72"
          >
            <Sidebar
              mobile
              onClose={() => setMobileOpen(false)}
              onNavigate={() => setMobileOpen(false)}
            />
          </div>
        </div>
      ) : null}
    </div>
  )
}
