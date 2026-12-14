import { Moon, Sun } from 'lucide-react'
import { useI18n } from '@/hooks/useI18n'
import { useTheme } from '@/hooks/useTheme'
import { cn } from '@/lib/utils'

export function ThemeToggle({ className }: { className?: string }) {
  const { t } = useI18n()
  const { resolvedTheme, toggleTheme } = useTheme()
  const isDark = resolvedTheme === 'dark'
  const targetLabel = isDark ? t('common.theme.light') : t('common.theme.dark')

  return (
    <button
      type="button"
      onClick={toggleTheme}
      className={cn(
        'grid size-9 place-items-center rounded-full border border-[color:var(--glass-border)] bg-surface/60 text-foreground backdrop-blur-sm sm:size-10',
        'transition-colors hover:border-primary/40 hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
        className,
      )}
      aria-label={`${t('common.theme')}: ${targetLabel}`}
      title={`${t('common.theme')}: ${targetLabel}`}
    >
      {isDark ? <Sun className="size-5" aria-hidden="true" /> : <Moon className="size-5" aria-hidden="true" />}
    </button>
  )
}
