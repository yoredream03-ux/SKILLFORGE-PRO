import { RefreshCw } from 'lucide-react'
import type { ComponentProps } from 'react'
import { Link, type LinkProps } from 'react-router-dom'
import { cn } from '@/lib/utils'

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger'
export type ButtonSize = 'sm' | 'md' | 'lg'

const baseStyles =
  'btn-ripple inline-flex items-center justify-center gap-2 rounded-pill font-semibold whitespace-nowrap ' +
  'transition-[background-color,color,box-shadow,transform] duration-200 ' +
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ' +
  'disabled:pointer-events-none disabled:opacity-60 active:scale-[0.98]'

const variantStyles: Record<ButtonVariant, string> = {
  primary: 'motion-lift btn-ember shadow-card hover:shadow-card-hover',
  secondary:
    'motion-lift border border-border-subtle bg-surface/80 text-foreground backdrop-blur-sm hover:border-primary/45 hover:bg-surface-muted',
  ghost: 'text-muted hover:bg-surface-muted hover:text-foreground',
  danger:
    'motion-lift bg-danger text-danger-foreground shadow-card hover:brightness-110 hover:shadow-card-hover',
}

const sizeStyles: Record<ButtonSize, string> = {
  sm: 'h-9 px-3.5 text-sm',
  md: 'h-11 px-5 text-sm',
  lg: 'h-12 px-6 text-base',
}

export function buttonStyles(variant: ButtonVariant = 'primary', size: ButtonSize = 'md', className?: string) {
  return cn(baseStyles, variantStyles[variant], sizeStyles[size], className)
}

export interface ButtonProps extends ComponentProps<'button'> {
  readonly variant?: ButtonVariant
  readonly size?: ButtonSize
  readonly isLoading?: boolean
}

export function Button({
  variant = 'primary',
  size = 'md',
  isLoading = false,
  className,
  children,
  disabled,
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={buttonStyles(variant, size, className)}
      disabled={disabled || isLoading}
      aria-busy={isLoading || undefined}
      {...props}
    >
      {isLoading ? <RefreshCw className="size-4 animate-spin" aria-hidden="true" /> : null}
      {children}
    </button>
  )
}

export interface ButtonLinkProps extends LinkProps {
  readonly variant?: ButtonVariant
  readonly size?: ButtonSize
}

export function ButtonLink({ variant = 'primary', size = 'md', className, ...props }: ButtonLinkProps) {
  return <Link className={buttonStyles(variant, size, className)} {...props} />
}
