import { ArrowLeft, Code2, Library, Star, UserRound } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Badge } from '@/components/ui/Badge'
import { ButtonLink } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import { Progress } from '@/components/ui/Progress'
import { useToast } from '@/components/ui/Toast'
import { currentProfileId, findProfile } from '@/data/demo'
import { achievementIcons } from '@/features/community/achievementIcons'
import { ReviewList } from '@/features/community/ReviewList'
import { SkillCard } from '@/features/overview/SkillCard'
import { SkillDetailModal } from '@/features/overview/SkillDetailModal'
import { useI18n } from '@/hooks/useI18n'
import { useSEO } from '@/hooks/useSEO'
import { achievementMeta } from '@/lib/achievements'
import { buildSkillMarkdown, downloadTextFile } from '@/lib/download'
import { formatCompactNumber } from '@/lib/i18n'
import { rankForXp, rankInfo, rankProgress } from '@/lib/rank'
import { identityMeta } from '@/lib/taxonomy'
import { cn } from '@/lib/utils'
import { resolveReviews } from '@/store/appData'
import { useAppActions, useAppData } from '@/store/AppDataProvider'
import type { Skill } from '@/types/domain'

/**
 * Public creator profile. `/profile` resolves the live local profile while
 * `/community/:profileId` resolves any seeded demo creator.
 */
export function ProfilePage() {
  const { profileId } = useParams<{ profileId: string }>()
  const { t, locale } = useI18n()
  const { skills, profile: currentProfile, data, savedIds, favoriteIds } = useAppData()
  const { toggleLibrary, toggleFavorite } = useAppActions()
  const showToast = useToast()
  const [selectedId, setSelectedId] = useState<string | null>(null)

  const profile = profileId ? findProfile(profileId) : currentProfile
  const isCurrent = profile?.id === currentProfileId

  useSEO({
    title: `${profile?.displayName ?? t('community.profile.notFoundTitle')} — SkillForge OS`,
    description: profile?.bio[locale] ?? t('community.profile.notFoundBody'),
    // Missing demo profiles are not real pages; keep them out of search indexes.
    noindex: !profile,
  })

  if (!profile) {
    return (
      <div className="page-shell max-w-4xl">
        <Link
          to="/community"
          className="inline-flex w-fit items-center gap-1.5 rounded text-xs font-bold text-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <ArrowLeft className="size-4 rtl:-scale-x-100" aria-hidden="true" />
          {t('community.profile.back')}
        </Link>
        <EmptyState
          icon={UserRound}
          title={t('community.profile.notFoundTitle')}
          description={t('community.profile.notFoundBody')}
          action={<ButtonLink to="/community">{t('community.profile.back')}</ButtonLink>}
          headingLevel={1}
        />
      </div>
    )
  }

  const rank = rankInfo(rankForXp(profile.xp))
  const identity = identityMeta[profile.identityColor]
  const authored = skills.filter((skill) => skill.authorId === profile.id)
  const written = resolveReviews(data).filter((review) => review.authorId === profile.id)
  const selectedSkill = skills.find((skill) => skill.id === selectedId) ?? null
  const progressInfo = rankProgress(profile.xp)

  function handleToggleSaved(skill: Skill) {
    const wasSaved = savedIds.has(skill.id)
    toggleLibrary(skill.id)
    showToast({
      message: wasSaved
        ? t('overview.toast.removed', { name: skill.name[locale] })
        : t('overview.toast.added', { name: skill.name[locale] }),
      tone: wasSaved ? 'info' : 'success',
    })
  }

  function handleToggleFavorite(skill: Skill) {
    const wasFavorite = favoriteIds.has(skill.id)
    toggleFavorite(skill.id)
    showToast({
      message: wasFavorite
        ? t('marketplace.toast.favoriteRemoved', { name: skill.name[locale] })
        : t('marketplace.toast.favoriteAdded', { name: skill.name[locale] }),
      tone: wasFavorite ? 'info' : 'success',
    })
  }

  function handleExport(skill: Skill) {
    const author = findProfile(skill.authorId)
    const ok = downloadTextFile(
      `${skill.slug}-${skill.version}.md`,
      buildSkillMarkdown(skill, author?.handle ?? '@local'),
    )
    showToast({
      message: ok
        ? t('marketplace.toast.exported', { name: skill.name[locale] })
        : t('marketplace.toast.exportFailed'),
      tone: ok ? 'success' : 'danger',
    })
  }

  return (
    <div className="page-shell max-w-6xl">
      <Link
        to="/community"
        className="inline-flex w-fit items-center gap-1.5 rounded text-xs font-bold text-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        <ArrowLeft className="size-4 rtl:-scale-x-100" aria-hidden="true" />
        {t('community.profile.back')}
      </Link>

      <Card className="flex flex-col gap-4 p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 items-start gap-3">
            <span
              aria-hidden="true"
              className={cn(
                'grid size-16 shrink-0 place-items-center rounded-3xl text-2xl font-black',
                identity.avatar,
              )}
            >
              {profile.displayName.slice(0, 1)}
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <h1 className="text-2xl font-black tracking-tight">{profile.displayName}</h1>
                {isCurrent ? <Badge tone="primary">{t('community.profile.you')}</Badge> : null}
                <Badge tone="neutral" withDot>
                  {t('common.demo')}
                </Badge>
              </div>
              <p className="text-xs text-muted">{profile.handle}</p>
              <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted">
                {profile.bio[locale]}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className={cn('rounded-pill border px-2.5 py-1 text-xs font-bold', rank.badge)}>
              {t(rank.labelKey)}
            </span>
            {isCurrent ? (
              <>
                <ButtonLink to="/builder" size="sm">
                  <Code2 className="size-4" aria-hidden="true" />
                  {t('community.profile.openBuilder')}
                </ButtonLink>
                <ButtonLink to="/my-skills" size="sm" variant="secondary">
                  <Library className="size-4" aria-hidden="true" />
                  {t('community.profile.openLibrary')}
                </ButtonLink>
              </>
            ) : (
              <ButtonLink to="/community" size="sm" variant="secondary">
                <ArrowLeft className="size-4 rtl:-scale-x-100" aria-hidden="true" />
                {t('community.profile.back')}
              </ButtonLink>
            )}
          </div>
        </div>

        <p className="rounded-xl border border-border-subtle bg-surface-muted/40 px-3 py-2 text-[11px] text-muted">
          {isCurrent ? t('community.profile.localNote') : t('community.profile.demoNote')}
        </p>
      </Card>

      <section
        aria-label={t('community.profile.stats')}
        className="grid grid-cols-2 gap-3 lg:grid-cols-4"
      >
        {[
          {
            label: t('community.profile.xp'),
            value: formatCompactNumber(locale, profile.xp),
          },
          {
            label: t('community.profile.reputation'),
            value: String(profile.reputation),
          },
          {
            label: t('community.profile.published'),
            value: String(authored.length),
          },
          {
            label: t('community.profile.reviews'),
            value: String(written.length),
          },
        ].map((stat) => (
          <Card key={stat.label} className="flex flex-col gap-1 p-4">
            <span className="text-[10px] font-bold tracking-wide text-muted uppercase">
              {stat.label}
            </span>
            <span className="text-xl font-black tabular-nums text-foreground">{stat.value}</span>
          </Card>
        ))}
      </section>

      <Card className="flex flex-col gap-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-foreground">
            {t('community.profile.rankProgress')}
          </h2>
          <span className={cn('rounded-pill border px-2 py-0.5 text-[11px] font-bold', rank.badge)}>
            {t(rank.labelKey)}
          </span>
        </div>
        <Progress
          value={progressInfo.percent}
          label={t('community.profile.rankProgress')}
          showValue
        />
        <p className="text-[11px] text-muted">
          {progressInfo.isMax
            ? t('community.profile.rankMax')
            : t('community.profile.rankRemaining', {
                xp: formatCompactNumber(locale, progressInfo.remaining),
              })}
        </p>
      </Card>

      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-foreground">
            {t('community.profile.authoredTitle')}
          </h2>
          <Badge tone="neutral">
            {t('community.profile.skillsCount', { count: authored.length })}
          </Badge>
        </div>

        {authored.length > 0 ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {authored.map((skill) => {
              const author = findProfile(skill.authorId)
              if (!author) return null
              return (
                <SkillCard
                  key={skill.id}
                  skill={skill}
                  author={author}
                  saved={savedIds.has(skill.id)}
                  favorited={favoriteIds.has(skill.id)}
                  onToggleFavorite={() => handleToggleFavorite(skill)}
                  onOpen={() => setSelectedId(skill.id)}
                  onToggleSaved={() => handleToggleSaved(skill)}
                  showProgress={Boolean(skill.ownedByUser)}
                />
              )
            })}
          </div>
        ) : (
          <EmptyState
            icon={Star}
            title={t('community.profile.authoredEmpty')}
            description={t('community.profile.demoNote')}
          />
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-bold text-foreground">
          {t('community.profile.reviewsTitle')}
        </h2>
        <ReviewList
          reviews={written}
          showSkill
          emptyTitle={t('community.profile.reviewsEmpty')}
          emptyBody={t('community.reviews.emptyBody')}
        />
      </section>

      <div className="flex flex-wrap gap-2">
        {profile.achievements.length > 0 ? (
          profile.achievements.map((id) => {
            const meta = achievementMeta[id]
            if (!meta) return null
            const Icon = achievementIcons[meta.icon]
            return (
              <span
                key={id}
                className="inline-flex items-center gap-1.5 rounded-pill border border-border-subtle bg-surface px-2.5 py-1 text-[11px] font-semibold text-foreground"
              >
                <Icon className="size-3.5 text-primary" aria-hidden="true" />
                {t(meta.titleKey)}
              </span>
            )
          })
        ) : null}
      </div>

      <SkillDetailModal
        skill={selectedSkill}
        author={selectedSkill ? (findProfile(selectedSkill.authorId) ?? null) : null}
        saved={selectedSkill ? savedIds.has(selectedSkill.id) : false}
        favorited={selectedSkill ? favoriteIds.has(selectedSkill.id) : false}
        onClose={() => setSelectedId(null)}
        onToggleSaved={() => {
          if (selectedSkill) handleToggleSaved(selectedSkill)
        }}
        onToggleFavorite={() => {
          if (selectedSkill) handleToggleFavorite(selectedSkill)
        }}
        onExport={() => {
          if (selectedSkill) handleExport(selectedSkill)
        }}
      />
    </div>
  )
}
