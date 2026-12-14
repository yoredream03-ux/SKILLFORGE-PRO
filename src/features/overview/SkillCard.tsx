import {
  ArrowUpRight,
  BadgeCheck,
  BookmarkCheck,
  BookmarkPlus,
  MoreHorizontal,
  Pencil,
  Star,
  Trash2,
  Users,
} from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Dropdown } from '@/components/ui/Dropdown'
import { StarRating } from '@/components/ui/StarRating'
import { Tooltip } from '@/components/ui/Tooltip'
import { useI18n } from '@/hooks/useI18n'
import { formatCompactNumber, formatNumber } from '@/lib/i18n'
import { rankForXp, rankInfo } from '@/lib/rank'
import { categoryMeta, identityMeta, levelKeys } from '@/lib/taxonomy'
import { cn } from '@/lib/utils'
import type { Skill, UserProfile } from '@/types/domain'

export interface SkillCardProps {
  readonly skill: Skill
  readonly author: UserProfile
  readonly saved: boolean
  /** Enables the vault star when provided. */
  readonly favorited?: boolean
  readonly onToggleFavorite?: () => void
  readonly onOpen: () => void
  readonly onToggleSaved: () => void
  /** Owned-skill actions; omit them where edit/delete are unavailable. */
  readonly onEdit?: () => void
  readonly onDelete?: () => void
  /** Hide the mastery bar on catalog cards that are not owned. */
  readonly showProgress?: boolean
}

export function SkillCard({
  skill,
  author,
  saved,
  favorited = false,
  onToggleFavorite,
  onOpen,
  onToggleSaved,
  onEdit,
  onDelete,
  showProgress = true,
}: SkillCardProps) {
  const { t, locale } = useI18n()
  const category = categoryMeta[skill.category]
  const identity = identityMeta[author.identityColor]
  const rank = rankInfo(rankForXp(author.xp))
  const name = skill.name[locale]
  const saveLabel = saved
    ? t('overview.card.removeLabel', { name })
    : t('overview.card.addLabel', { name })
  const favoriteLabel = favorited
    ? t('marketplace.card.favoriteRemove', { name })
    : t('marketplace.card.favoriteAdd', { name })

  return (
    <article
      data-testid="skill-card"
      className="group/card glass-card glass-card-hover relative flex flex-col p-4 active:scale-[0.995]"
    >
      <span aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden rounded-card">
        <span
          className={cn(
            'absolute -top-16 -end-16 hidden size-40 rounded-full opacity-0 blur-3xl transition-opacity duration-500 group-hover/card:opacity-100 sm:block',
            category.orb,
          )}
        />
      </span>

      <div className="relative flex flex-wrap items-center gap-1.5">
        <span className={cn('inline-flex items-center rounded-pill border px-2 py-0.5 text-[10px] font-bold', category.chip)}>
          {t(category.labelKey)}
        </span>
        {skill.verified ? (
          <span
            className="grid size-5 place-items-center rounded-full bg-primary/12 text-primary"
            title={t('overview.card.verified')}
            aria-label={t('overview.card.verified')}
          >
            <BadgeCheck className="size-3.5" aria-hidden="true" />
          </span>
        ) : null}
        {skill.ownedByUser ? (
          <Badge tone="primary" className="ms-auto px-2 py-0.5 text-[10px]">
            {t('overview.card.owned')}
          </Badge>
        ) : null}
      </div>

      <h3 className="relative mt-2.5 text-base leading-snug font-bold text-foreground">
        <button
          type="button"
          onClick={onOpen}
          className="text-start transition-colors hover:text-primary active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          {name}
        </button>
      </h3>
      <p className="relative mt-1 line-clamp-2 text-xs leading-relaxed text-muted">{skill.tagline[locale]}</p>

      <div className="relative mt-3 flex items-center gap-1.5 text-[11px] text-muted">
        <span
          aria-hidden="true"
          className={cn('grid size-5 shrink-0 place-items-center rounded-full text-[9px] font-bold', identity.avatar)}
        >
          {author.displayName.slice(0, 1)}
        </span>
        <span className="min-w-0 truncate">{t('overview.card.by', { name: author.displayName })}</span>
        <span className={cn('ms-auto shrink-0 text-[10px] font-bold', rank.text)}>{t(rank.labelKey)}</span>
      </div>

      <div className="relative mt-3 flex items-center gap-1.5">
        <StarRating value={skill.rating} label={t('overview.card.ratingLabel')} />
        <span className="text-xs font-bold tabular-nums text-foreground">
          {formatNumber(locale, skill.rating, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}
        </span>
        <span className="truncate text-[10px] text-muted">
          {t('overview.card.reviews', { count: formatNumber(locale, skill.reviewCount) })}
        </span>
      </div>

      <div className="relative mt-1.5 flex items-center gap-1.5 text-[10px] text-muted">
        <Users className="size-3.5" aria-hidden="true" />
        <span>{t('overview.card.uses', { count: formatCompactNumber(locale, skill.usageCount) })}</span>
        <span className="ms-auto rounded-md bg-surface-muted px-1.5 py-0.5 font-semibold">
          {t(levelKeys[skill.level])}
        </span>
      </div>

      {showProgress ? (
        <div className="relative mt-3 flex flex-col gap-1">
          <div className="flex items-baseline justify-between gap-2 text-[10px]">
            <span className="font-medium text-muted">{t('overview.card.progress')}</span>
            <span className="font-bold tabular-nums text-foreground">{skill.progress}%</span>
          </div>
          <div
            role="progressbar"
            aria-label={t('overview.card.progress')}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={skill.progress}
            className="h-1.5 w-full overflow-hidden rounded-pill bg-surface-muted"
          >
            <div
              className={cn('h-full rounded-pill transition-[width] duration-700 ease-out', category.bar)}
              style={{ width: `${skill.progress}%` }}
            />
          </div>
        </div>
      ) : null}

      <div className="relative mt-auto flex items-center gap-1.5 pt-4">
        <Button variant="secondary" size="sm" onClick={onOpen} className="flex-1">
          {t('overview.card.open')}
          <ArrowUpRight className="size-3.5 rtl:-scale-x-100" aria-hidden="true" />
        </Button>

        {onToggleFavorite ? (
          <Tooltip content={favorited ? t('marketplace.card.favoriteOn') : t('marketplace.card.favoriteOff')}>
            <button
              type="button"
              onClick={onToggleFavorite}
              aria-label={favoriteLabel}
              aria-pressed={favorited}
              className={cn(
                'grid size-9 place-items-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
                favorited
                  ? 'border-warning/40 bg-warning/12 text-warning'
                  : 'border-border-subtle bg-surface text-muted hover:bg-surface-muted hover:text-foreground',
              )}
            >
              <Star
                className={cn('size-4', favorited && 'fill-current')}
                aria-hidden="true"
              />
            </button>
          </Tooltip>
        ) : null}

        <Tooltip content={saved ? t('overview.card.saved') : t('overview.card.add')}>
          <button
            type="button"
            onClick={onToggleSaved}
            aria-label={saveLabel}
            aria-pressed={saved}
            className={cn(
              'grid size-9 place-items-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
              saved
                ? 'border-primary/40 bg-primary/12 text-primary'
                : 'border-border-subtle bg-surface text-muted hover:bg-surface-muted hover:text-foreground',
            )}
          >
            {saved ? (
              <BookmarkCheck className="size-4" aria-hidden="true" />
            ) : (
              <BookmarkPlus className="size-4" aria-hidden="true" />
            )}
          </button>
        </Tooltip>

        {skill.ownedByUser && onEdit && onDelete ? (
          <Dropdown
            label={t('overview.card.actions', { name })}
            trigger={<MoreHorizontal className="size-4" aria-hidden="true" />}
            items={[
              { label: t('overview.card.edit'), icon: Pencil, onClick: onEdit },
              { label: t('overview.card.delete'), icon: Trash2, onClick: onDelete },
            ]}
          />
        ) : null}
      </div>
    </article>
  )
}
