import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

export interface CardProps extends ComponentProps<'div'> {
  /** Adds a hover lift and stronger elevation. */
  readonly interactive?: boolean
}

export function Card({ className, interactive = false, ...props }: CardProps) {
  return (
    <div
      className={cn(
        'glass-card card-pad',
        interactive && 'glass-card-hover',
        className,
      )}
      {...props}
    />
  )
}
