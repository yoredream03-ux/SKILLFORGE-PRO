import { Globe } from 'lucide-react'
import { useI18n } from '@/hooks/useI18n'
import { LOCALES } from '@/lib/i18n'
import { cn } from '@/lib/utils'

export function LanguageToggle({ className }: { className?: string }) {
  const { locale, toggleLocale, t } = useI18n()
  const nextLocale = locale === 'ar' ? 'en' : 'ar'

  return (
    <button
      type="button"
      onClick={toggleLocale}
      className={cn(
        'inline-flex h-9 items-center gap-1.5 rounded-full border border-[color:var(--glass-border)] bg-surface/60 px-2.5 backdrop-blur-sm sm:h-10 sm:px-3',
        'text-sm font-semibold text-foreground transition-colors hover:border-primary/40 hover:bg-surface-muted',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
        className,
      )}
      aria-label={t('common.switchTo', { language: LOCALES[nextLocale].nativeLabel })}
      title={t('common.switchTo', { language: LOCALES[nextLocale].nativeLabel })}
    >
      <Globe className="size-4" aria-hidden="true" />
      <span aria-hidden="true" className="text-xs font-bold">
        {nextLocale === 'ar' ? 'ع' : 'EN'}
      </span>
    </button>
  )
}
