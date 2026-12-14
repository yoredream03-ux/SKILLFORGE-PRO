import { Bell, ChevronDown, CircleHelp, Menu, Settings, UserRound } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { findNavItem } from '@/app/navigation'
import { Badge } from '@/components/ui/Badge'
import { Dropdown } from '@/components/ui/Dropdown'
import { LanguageToggle } from '@/components/layout/LanguageToggle'
import { ThemeToggle } from '@/components/layout/ThemeToggle'
import { useI18n } from '@/hooks/useI18n'
import { appEnv } from '@/lib/env'

export interface TopbarProps {
  readonly onOpenMobile: () => void
}

export function Topbar({ onOpenMobile }: TopbarProps) {
  const { t } = useI18n()
  const { pathname } = useLocation()
  const current = findNavItem(pathname)
  const title = current ? t(current.labelKey) : appEnv.name
  const [scrolled, setScrolled] = useState(false)

  // The header gains its stronger blur/shadow after a short scroll. rAF keeps
  // the listener cheap and state only changes when the threshold is crossed.
  useEffect(() => {
    let frame = 0
    const update = () => {
      frame = 0
      setScrolled(window.scrollY > 6)
    }
    const onScroll = () => {
      if (frame === 0) frame = window.requestAnimationFrame(update)
    }

    update()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      if (frame !== 0) window.cancelAnimationFrame(frame)
    }
  }, [])

  const iconButton =
    'grid size-9 shrink-0 place-items-center rounded-full border border-[color:var(--glass-border)] bg-surface/60 text-foreground backdrop-blur-sm transition-colors hover:border-primary/40 hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:size-10'

  return (
    <header
      data-scrolled={scrolled ? 'true' : 'false'}
      className="topbar sticky top-0 z-30 px-3 pt-3 sm:px-5 lg:px-6"
    >
      <div className="topbar-inner flex h-14 items-center gap-1.5 rounded-2xl px-2 sm:gap-3 sm:px-3">
        <button
          type="button"
          onClick={onOpenMobile}
          aria-label={t('nav.openMenu')}
          className={`${iconButton} lg:hidden`}
        >
          <Menu className="size-5" aria-hidden="true" />
        </button>

        <div className="min-w-0 flex-1">
          <p className="hidden text-[10px] font-bold tracking-[0.18em] text-muted uppercase sm:block">
            {appEnv.name} {appEnv.version}
          </p>
          <p className="truncate text-sm font-bold text-foreground sm:text-base">{title}</p>
        </div>

        <Badge tone="primary" withDot className="hidden md:inline-flex">
          {t('header.demo')}
        </Badge>

        <LanguageToggle />
        <ThemeToggle />

        <Link
          to="/notifications"
          aria-label={t('header.notifications')}
          className={iconButton}
        >
          <Bell className="size-5" aria-hidden="true" />
        </Link>

        <Dropdown
          label={t('header.userMenu')}
          trigger={
            <>
              <span
                aria-hidden="true"
                className="grid size-7 place-items-center rounded-full bg-primary/15 text-xs font-bold text-primary ring-1 ring-primary/30"
              >
                H
              </span>
              <span className="hidden text-sm font-semibold text-foreground sm:block">Hakim</span>
              <ChevronDown className="hidden size-3.5 text-muted sm:block" aria-hidden="true" />
            </>
          }
          items={[
            { label: t('nav.profile'), href: '/profile', icon: UserRound },
            { label: t('nav.settings'), href: '/settings', icon: Settings },
            { label: t('nav.help'), href: '/help', icon: CircleHelp },
          ]}
        />
      </div>
    </header>
  )
}
