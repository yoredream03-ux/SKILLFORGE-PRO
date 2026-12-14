import type { LucideIcon } from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { Card } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import { Progress } from '@/components/ui/Progress'
import { useI18n } from '@/hooks/useI18n'
import { useSEO } from '@/hooks/useSEO'
import type { TranslationKey } from '@/lib/i18n'

export interface PlaceholderPageProps {
  readonly titleKey: TranslationKey
  readonly bodyKey: TranslationKey
  readonly icon: LucideIcon
}

const TOTAL_PHASES = 8
const COMPLETED_PHASES = 8

/**
 * Honest placeholder for sections that are not part of the eight delivery
 * phases yet. Renders no interactive controls that pretend to work.
 */
export function PlaceholderPage({ titleKey, bodyKey, icon }: PlaceholderPageProps) {
  const { t } = useI18n()
  useSEO({ title: `${t(titleKey)} — SkillForge OS`, description: t(bodyKey) })

  return (
    <div className="page-shell max-w-4xl">
      <header className="page-header">
        <div className="page-badges">
          <Badge tone="primary">{t('placeholder.badge')}</Badge>
          <Badge tone="neutral" withDot>
            {t('common.demo')}
          </Badge>
          <Badge tone="neutral">{t('common.localOnly')}</Badge>
        </div>
        <div>
          <h1 className="page-title">{t(titleKey)}</h1>
          <p className="page-lead">{t(bodyKey)}</p>
        </div>
      </header>

      <Card className="flex flex-col gap-5">
        <EmptyState icon={icon} title={t('placeholder.roadmap')} description={t('placeholder.note')} />

        <div className="flex flex-col gap-2">
          <Progress
            label={t('placeholder.roadmap')}
            value={COMPLETED_PHASES}
            max={TOTAL_PHASES}
            tone="secondary"
            showValue
          />
          <p className="text-xs text-muted">
            {t('placeholder.progress', { done: COMPLETED_PHASES, total: TOTAL_PHASES })}
          </p>
        </div>

        <p className="border-t border-border-subtle pt-4 text-xs text-muted">{t('placeholder.demoNote')}</p>
      </Card>
    </div>
  )
}
