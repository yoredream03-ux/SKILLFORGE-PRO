import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import type { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface DropdownItem {
  readonly label: string
  readonly icon?: LucideIcon
  readonly href?: string
  readonly onClick?: () => void
}

export interface DropdownProps {
  /** Accessible name for the trigger button. */
  readonly label: string
  readonly trigger: ReactNode
  readonly items: readonly DropdownItem[]
  readonly align?: 'start' | 'end'
  readonly className?: string
}

/**
 * Disclosure dropdown: `aria-expanded` + `aria-controls`, closes on outside click
 * and Escape, and never traps focus (items remain in the tab order).
 */
export function Dropdown({ label, trigger, items, align = 'end', className }: DropdownProps) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const panelId = useId()
  const { pathname } = useLocation()

  // A navigation triggered outside the menu must not leave it open.
  useEffect(() => {
    setOpen(false)
  }, [pathname])

  useEffect(() => {
    if (!open) return

    function handlePointerDown(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      event.preventDefault()
      setOpen(false)
      triggerRef.current?.focus()
    }

    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open])

  return (
    <div ref={rootRef} className={cn('relative', className)}>
      <button
        ref={triggerRef}
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
        className="inline-flex items-center gap-2 rounded-full border border-[color:var(--glass-border)] bg-surface/60 p-1 pe-2 text-sm font-semibold backdrop-blur-sm transition-colors hover:border-primary/40 hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        {trigger}
      </button>

      {open ? (
        <div
          id={panelId}
          className={cn(
            'absolute top-[calc(100%+0.5rem)] z-50 w-56 animate-scale-in rounded-xl border border-[color:var(--glass-border)] bg-surface-raised/95 p-1.5 shadow-card-hover backdrop-blur-xl',
            align === 'end' ? 'end-0 origin-top' : 'start-0 origin-top',
          )}
        >
          <ul className="flex flex-col">
            {items.map((item) => {
              const Icon = item.icon
              const itemClass =
                'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium text-muted transition-colors hover:bg-surface-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring'

              return (
                <li key={item.label}>
                  {item.href ? (
                    <Link to={item.href} className={itemClass} onClick={() => setOpen(false)}>
                      {Icon ? <Icon className="size-4" aria-hidden="true" /> : null}
                      {item.label}
                    </Link>
                  ) : (
                    <button
                      type="button"
                      className={cn(itemClass, 'text-start')}
                      onClick={() => {
                        item.onClick?.()
                        setOpen(false)
                      }}
                    >
                      {Icon ? <Icon className="size-4" aria-hidden="true" /> : null}
                      {item.label}
                    </button>
                  )}
                </li>
              )
            })}
          </ul>
        </div>
      ) : null}
    </div>
  )
}
