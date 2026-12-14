import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

export interface EmptyStateProps {
  readonly icon: LucideIcon
  readonly title: string
  readonly description: string
  readonly action?: ReactNode
  readonly className?: string
  /** Use 1 when the empty state is the page's primary heading. */
  readonly headingLevel?: 1 | 2 | 3
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
  headingLevel = 2,
}: EmptyStateProps) {
  const Heading = `h${headingLevel}` as 'h1' | 'h2' | 'h3'

  return (
    <div
      className={cn(
        'flex flex-col items-center gap-3 rounded-card border border-dashed border-border-subtle bg-surface-muted/40 px-5 py-10 text-center',
        className,
      )}
    >
      <span className="grid size-12 place-items-center rounded-2xl bg-primary/10 text-primary ring-1 ring-primary/20">
        <Icon className="size-6" aria-hidden="true" />
      </span>
      <Heading className="text-base font-bold text-foreground">{title}</Heading>
      <p className="max-w-md text-sm text-muted">{description}</p>
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  )
}
