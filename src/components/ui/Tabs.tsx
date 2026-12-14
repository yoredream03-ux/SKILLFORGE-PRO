import { useRef, type KeyboardEvent, type ReactNode } from 'react'
import { cn } from '@/lib/utils'

export interface TabItem {
  readonly id: string
  readonly label: string
}

export interface TabsProps {
  readonly items: readonly TabItem[]
  readonly value: string
  readonly onChange: (id: string) => void
  /** Accessible name for the tab list. */
  readonly label: string
  readonly children: ReactNode
  readonly className?: string
}

/** Controlled tabs with arrow-key navigation and a single active panel. */
export function Tabs({ items, value, onChange, label, children, className }: TabsProps) {
  const refs = useRef<Array<HTMLButtonElement | null>>([])

  function handleKeyDown(event: KeyboardEvent<HTMLElement>, index: number) {
    const lastIndex = items.length - 1
    const direction =
      event.currentTarget.closest<HTMLElement>('[dir]')?.getAttribute('dir') ??
      window.getComputedStyle(event.currentTarget).direction
    const rtl = direction === 'rtl'
    let nextIndex = index

    switch (event.key) {
      case 'ArrowRight':
        nextIndex = rtl ? (index === 0 ? lastIndex : index - 1) : index === lastIndex ? 0 : index + 1
        break
      case 'ArrowLeft':
        nextIndex = rtl ? (index === lastIndex ? 0 : index + 1) : index === 0 ? lastIndex : index - 1
        break
      case 'Home':
        nextIndex = 0
        break
      case 'End':
        nextIndex = lastIndex
        break
      default:
        return
    }

    event.preventDefault()
    onChange(items[nextIndex].id)
    refs.current[nextIndex]?.focus()
  }

  const active = items.find((item) => item.id === value) ?? items[0]

  return (
    <div className={cn('flex flex-col gap-4', className)}>
      <div
        role="tablist"
        aria-label={label}
        className="inline-flex w-full max-w-full gap-1 overflow-x-auto rounded-full border border-[color:var(--glass-border)] bg-surface/50 p-1 backdrop-blur-sm"
      >
        {items.map((item, index) => {
          const selected = item.id === active?.id
          return (
            <button
              key={item.id}
              ref={(node) => {
                refs.current[index] = node
              }}
              type="button"
              role="tab"
              id={`tab-${item.id}`}
              aria-selected={selected}
              aria-controls={selected ? `panel-${item.id}` : undefined}
              tabIndex={selected ? 0 : -1}
              onClick={() => onChange(item.id)}
              onKeyDown={(event) => handleKeyDown(event, index)}
              className={cn(
                'rounded-full px-3.5 py-1.5 text-sm font-semibold whitespace-nowrap transition-colors',
                'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
                selected
                  ? 'bg-surface text-foreground shadow-card ring-1 ring-primary/25'
                  : 'text-muted hover:text-foreground',
              )}
            >
              {item.label}
            </button>
          )
        })}
      </div>

      <div
        role="tabpanel"
        id={`panel-${active?.id}`}
        aria-labelledby={`tab-${active?.id}`}
        tabIndex={0}
        className="focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
      >
        {children}
      </div>
    </div>
  )
}
