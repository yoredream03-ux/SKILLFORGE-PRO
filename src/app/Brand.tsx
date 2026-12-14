import { Sparkles } from 'lucide-react'
import { Link } from 'react-router-dom'
import { appEnv } from '@/lib/env'
import { cn } from '@/lib/utils'

export interface BrandProps {
  readonly collapsed?: boolean
  readonly onNavigate?: () => void
}

const shortName = appEnv.name.replace(/\s*OS$/i, '')

export function Brand({ collapsed = false, onNavigate }: BrandProps) {
  return (
    <Link
      to="/"
      onClick={onNavigate}
      aria-label={`${appEnv.name} — home`}
      className="group flex min-w-0 items-center gap-2.5 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
    >
      <span className="brand-mark grid size-9 shrink-0 place-items-center rounded-xl ring-1 ring-white/20">
        <Sparkles
          className="motion-tilt-brand size-5"
          aria-hidden="true"
        />
      </span>
      <span className={cn('flex min-w-0 flex-col leading-tight', collapsed && 'sr-only')}>
        <span className="truncate text-sm font-extrabold tracking-tight text-foreground">{shortName}</span>
        <span className="text-[10px] font-bold tracking-[0.2em] text-muted uppercase">OS {appEnv.version}</span>
      </span>
    </Link>
  )
}
