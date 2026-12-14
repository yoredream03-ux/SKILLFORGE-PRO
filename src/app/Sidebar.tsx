import { PanelLeftClose, PanelLeftOpen, X } from 'lucide-react'
import { useLayoutEffect, useRef, useState } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { Brand } from '@/app/Brand'
import { navGroups } from '@/app/navigation'
import { Tooltip } from '@/components/ui/Tooltip'
import { useI18n } from '@/hooks/useI18n'
import { appEnv } from '@/lib/env'
import { cn } from '@/lib/utils'

export interface SidebarProps {
  readonly collapsed?: boolean
  readonly onToggleCollapsed?: () => void
  /** Mobile drawer mode: renders a close button instead of the collapse toggle. */
  readonly mobile?: boolean
  readonly onClose?: () => void
  readonly onNavigate?: () => void
}

function isItemActive(href: string, pathname: string): boolean {
  return href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`)
}

export function Sidebar({
  collapsed = false,
  onToggleCollapsed,
  mobile = false,
  onClose,
  onNavigate,
}: SidebarProps) {
  const { t, locale } = useI18n()
  const { pathname } = useLocation()
  const navRef = useRef<HTMLDivElement>(null)
  const [indicator, setIndicator] = useState<{ top: number; height: number } | null>(null)

  // Measure the active link so a single pill can glide between entries.
  useLayoutEffect(() => {
    const nav = navRef.current
    if (!nav) return

    const measure = () => {
      const activeLink = nav.querySelector<HTMLElement>('[aria-current="page"]')
      if (!activeLink) {
        setIndicator(null)
        return
      }
      // Measure against the scroll container so the pill is correct in both
      // nav groups and while the list is scrolled.
      const navRect = nav.getBoundingClientRect()
      const linkRect = activeLink.getBoundingClientRect()
      setIndicator({ top: linkRect.top - navRect.top + nav.scrollTop, height: linkRect.height })
    }

    measure()

    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure)
      return () => window.removeEventListener('resize', measure)
    }

    const observer = new ResizeObserver(measure)
    observer.observe(nav)
    window.addEventListener('resize', measure)

    return () => {
      observer.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [pathname, collapsed, locale])

  const toggleLabel = collapsed ? t('nav.expandSidebar') : t('nav.collapseSidebar')

  return (
    <aside
      data-collapsed={collapsed}
      className={cn(
        'flex flex-col',
        mobile
          ? 'glass-panel h-full w-72 rounded-e-[1.6rem] border-s-0'
          : 'glass-panel fixed inset-y-3 start-3 z-40 hidden rounded-[1.6rem] transition-[width] duration-300 lg:flex',
        !mobile && (collapsed ? 'lg:w-20' : 'lg:w-72'),
      )}
    >
      <div
        className={cn(
          'flex shrink-0 items-center gap-2 border-b border-[color:var(--glass-border)] px-3',
          collapsed && !mobile ? 'h-auto flex-col justify-center py-3' : 'h-16',
        )}
      >
        <Brand collapsed={collapsed && !mobile} onNavigate={onNavigate} />

        {mobile ? (
          <button
            type="button"
            onClick={onClose}
            aria-label={t('nav.closeMenu')}
            className="ms-auto grid size-9 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-surface-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        ) : (
          <Tooltip content={toggleLabel} className={collapsed && !mobile ? undefined : 'ms-auto'}>
            <button
              type="button"
              onClick={onToggleCollapsed}
              aria-label={toggleLabel}
              aria-expanded={!collapsed}
              className="grid size-8 shrink-0 place-items-center rounded-lg text-muted transition-colors hover:bg-surface-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              {collapsed ? (
                <PanelLeftOpen className="size-4 rtl:-scale-x-100" aria-hidden="true" />
              ) : (
                <PanelLeftClose className="size-4 rtl:-scale-x-100" aria-hidden="true" />
              )}
            </button>
          </Tooltip>
        )}
      </div>

      <div ref={navRef} className="sidebar-scroll relative flex-1 overflow-y-auto px-2.5 py-3">
        {indicator ? (
          <span
            aria-hidden="true"
            className="nav-indicator pointer-events-none absolute inset-x-2.5 z-0 rounded-xl transition-[top,height] duration-300 ease-out"
            style={{ top: indicator.top, height: indicator.height }}
          />
        ) : null}

        <nav aria-label={t('nav.sidebarLabel')}>
          {navGroups.map((group, groupIndex) => (
            <div key={group.id} className="relative">
              <p
                className={cn(
                  'px-3 pt-3 pb-1 text-[10px] font-bold tracking-[0.16em] text-muted uppercase',
                  collapsed && 'sr-only',
                )}
              >
                {t(group.labelKey)}
              </p>
              {collapsed && groupIndex > 0 ? (
                <div className="mx-2 my-2 border-t border-border-subtle" aria-hidden="true" />
              ) : null}

              <ul className="flex flex-col gap-0.5 pb-1">
                {group.items.map((item) => {
                  const Icon = item.icon
                  const active = isItemActive(item.href, pathname)
                  return (
                    <li key={item.id}>
                      <NavLink
                        to={item.href}
                        end={item.href === '/'}
                        onClick={onNavigate}
                        title={collapsed ? t(item.labelKey) : undefined}
                        data-nav-id={item.id}
                        className={cn(
                          'group relative z-10 flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition-colors',
                          'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
                          collapsed && 'justify-center px-0',
                          active ? 'text-foreground' : 'text-muted hover:text-foreground',
                        )}
                      >
                        <Icon
                          className={cn(
                            'motion-tilt size-5 shrink-0',
                            active && 'text-primary',
                          )}
                          aria-hidden="true"
                        />
                        <span className={cn('truncate', collapsed && 'sr-only')}>{t(item.labelKey)}</span>
                        {!collapsed ? (
                          item.badgeKey !== undefined ? (
                            <span
                              aria-hidden="true"
                              className={cn(
                                'ms-auto rounded-md px-1.5 py-0.5 text-[9px] font-bold',
                                active ? 'bg-primary/15 text-primary' : 'bg-primary/10 text-primary',
                              )}
                            >
                              {t(item.badgeKey)}
                            </span>
                          ) : item.phase !== undefined ? (
                            <span
                              aria-hidden="true"
                              className={cn(
                                'ms-auto rounded-md px-1.5 py-0.5 text-[10px] font-bold tabular-nums',
                                active ? 'bg-primary/15 text-primary' : 'bg-surface-muted text-muted',
                              )}
                            >
                              {item.phase}
                            </span>
                          ) : (
                            <span
                              aria-hidden="true"
                              className="ms-auto rounded-md bg-surface-muted px-1.5 py-0.5 text-[9px] font-bold text-muted"
                            >
                              {t('nav.planned')}
                            </span>
                          )
                        ) : null}
                      </NavLink>
                    </li>
                  )
                })}
              </ul>
            </div>
          ))}
        </nav>
      </div>

      <div className="border-t border-border-subtle p-3">
        {!collapsed ? (
          <p className="mb-2 flex items-center gap-1.5 text-[11px] text-muted">
            <span className="size-1.5 rounded-full bg-success" aria-hidden="true" />
            {t('sidebar.localOnly')}
          </p>
        ) : null}
        <p
          className={cn(
            'text-[11px] font-semibold text-muted',
            collapsed && 'text-center text-[10px]',
          )}
        >
          {collapsed ? appEnv.version : `${appEnv.name} ${appEnv.version}`}
        </p>
      </div>
    </aside>
  )
}
