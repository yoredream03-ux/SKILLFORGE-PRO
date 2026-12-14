import { ArrowUpRight, Check } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Badge } from '@/components/ui/Badge'
import { Card } from '@/components/ui/Card'
import { Progress } from '@/components/ui/Progress'
import { Tabs } from '@/components/ui/Tabs'
import { currentProfileId, demoProfiles } from '@/data/demo'
import { achievementIcons } from '@/features/community/achievementIcons'
import { ReviewList } from '@/features/community/ReviewList'
import { useI18n } from '@/hooks/useI18n'
import { useSEO } from '@/hooks/useSEO'
import {
  achievementMeta,
  achievementOrder,
  localAchievements,
  type LocalAchievementMetric,
} from '@/lib/achievements'
import { formatCompactNumber } from '@/lib/i18n'
import { rankForXp, rankInfo } from '@/lib/rank'
import { identityMeta } from '@/lib/taxonomy'
import { cn } from '@/lib/utils'
import { resolveLocalReviews, resolveReviews } from '@/store/appData'
import { useAppData } from '@/store/AppDataProvider'
import type { UserProfile } from '@/types/domain'

type CommunityTab = 'creators' | 'leaderboard' | 'reviews' | 'achievements'

function profileHref(profileId: string): string {
  return profileId === currentProfileId ? '/profile' : `/community/${profileId}`
}

function ProfileCard({ profile }: { readonly profile: UserProfile }) {
  const { t, locale } = useI18n()
  const rank = rankInfo(rankForXp(profile.xp))
  const identity = identityMeta[profile.identityColor]
  const isYou = profile.id === currentProfileId

  return (
    <Card
      interactive
      data-testid="profile-card"
      className="flex flex-col gap-3 p-4"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            aria-hidden="true"
            className={cn(
              'grid size-11 shrink-0 place-items-center rounded-2xl text-base font-black',
              identity.avatar,
            )}
          >
            {profile.displayName.slice(0, 1)}
          </span>
          <div className="min-w-0">
            <h3 className="truncate text-sm font-bold text-foreground">
              <Link
                to={profileHref(profile.id)}
                className="rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring hover:text-primary"
              >
                {profile.displayName}
              </Link>
            </h3>
            <p className="truncate text-[11px] text-muted">{profile.handle}</p>
          </div>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <span className={cn('rounded-pill border px-2 py-0.5 text-[10px] font-bold', rank.badge)}>
            {t(rank.labelKey)}
          </span>
          {isYou ? <Badge tone="primary">{t('community.profile.you')}</Badge> : null}
        </div>
      </div>

      <p className="line-clamp-3 text-xs leading-relaxed text-muted">{profile.bio[locale]}</p>

      <div className="flex items-center justify-between gap-2 border-t border-border-subtle pt-2 text-[11px]">
        <span className="font-semibold text-foreground">
          {formatCompactNumber(locale, profile.xp)} XP
        </span>
        <span className="text-muted">
          {t('community.profile.skillsCount', { count: profile.publishedSkills })}
        </span>
      </div>

      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] text-muted">
          {t('community.profile.badgesCount', { count: profile.achievements.length })}
        </span>
        <Link
          to={profileHref(profile.id)}
          className="inline-flex items-center gap-1 rounded text-[11px] font-bold text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          {t('community.profile.viewProfile')}
          <ArrowUpRight className="size-3.5" aria-hidden="true" />
        </Link>
      </div>
    </Card>
  )
}

function Leaderboard({ profiles }: { readonly profiles: readonly UserProfile[] }) {
  const { t, locale } = useI18n()

  return (
    <Card className="overflow-hidden p-0">
      <ol className="divide-y divide-border-subtle">
        {profiles.map((profile, index) => {
          const rank = rankInfo(rankForXp(profile.xp))
          const identity = identityMeta[profile.identityColor]
          const isYou = profile.id === currentProfileId
          return (
            <li key={profile.id}>
              <Link
                to={profileHref(profile.id)}
                className={cn(
                  'flex items-center gap-3 px-3 py-3 transition-colors hover:bg-surface-muted/60 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring sm:px-4',
                  isYou && 'bg-primary/5',
                )}
              >
                <span className="sr-only">
                  {t('community.leaderboard.position', { position: index + 1 })}
                </span>
                <span className="w-5 text-center text-xs font-bold tabular-nums text-muted">
                  {index + 1}
                </span>
                <span
                  aria-hidden="true"
                  className={cn(
                    'grid size-9 shrink-0 place-items-center rounded-full text-xs font-bold',
                    identity.avatar,
                  )}
                >
                  {profile.displayName.slice(0, 1)}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 truncate text-sm font-bold text-foreground">
                    {profile.displayName}
                    {isYou ? <Badge tone="primary">{t('community.leaderboard.you')}</Badge> : null}
                  </p>
                  <p className="truncate text-[10px] text-muted">
                    {t(rank.labelKey)} ·{' '}
                    {t('community.leaderboard.reputation', { value: profile.reputation })}
                  </p>
                </div>
                <span className="shrink-0 text-xs font-bold tabular-nums text-foreground">
                  {formatCompactNumber(locale, profile.xp)} XP
                </span>
              </Link>
            </li>
          )
        })}
      </ol>
      <p className="border-t border-border-subtle px-4 py-2 text-[10px] text-muted">
        {t('community.leaderboard.note')}
      </p>
    </Card>
  )
}

function AchievementsPanel() {
  const { t } = useI18n()
  const { profile, data, savedIds, favoriteIds } = useAppData()

  const metrics: Record<LocalAchievementMetric, number> = {
    localSkills: data.localSkills.length,
    saved: savedIds.size,
    favorites: favoriteIds.size,
    reviews: resolveLocalReviews(data).length,
  }

  const unlockedLocal = localAchievements.filter(
    (achievement) => metrics[achievement.metric] >= achievement.target,
  ).length

  return (
    <div className="flex flex-col gap-5">
      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-foreground">
              {t('community.achievements.localTitle')}
            </h2>
            <p className="text-[11px] text-muted">
              {t('community.achievements.localSubtitle')}
            </p>
          </div>
          <Badge tone={unlockedLocal > 0 ? 'success' : 'neutral'}>
            {unlockedLocal} / {localAchievements.length}
          </Badge>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          {localAchievements.map((achievement) => {
            const value = metrics[achievement.metric]
            const current = Math.min(value, achievement.target)
            const unlocked = value >= achievement.target
            const Icon = achievementIcons[achievement.icon]
            return (
              <Card key={achievement.id} className="flex flex-col gap-3 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-start gap-2.5">
                    <span
                      className={cn(
                        'grid size-9 shrink-0 place-items-center rounded-xl',
                        unlocked ? 'bg-success/15 text-success' : 'bg-surface-muted text-muted',
                      )}
                    >
                      <Icon className="size-5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <h3 className="text-xs font-bold text-foreground">
                        {t(achievement.titleKey)}
                      </h3>
                      <p className="text-[11px] leading-relaxed text-muted">
                        {t(achievement.bodyKey)}
                      </p>
                    </div>
                  </div>
                  <Badge tone={unlocked ? 'success' : 'neutral'}>
                    {unlocked
                      ? t('community.achievements.unlocked')
                      : t('community.achievements.locked')}
                  </Badge>
                </div>
                <Progress
                  value={current}
                  max={achievement.target}
                  label={t('community.achievements.progress', {
                    current,
                    target: achievement.target,
                  })}
                  tone={unlocked ? 'success' : 'primary'}
                  showValue
                />
              </Card>
            )
          })}
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <div>
          <h2 className="text-sm font-bold text-foreground">
            {t('community.achievements.badgeTitle')}
          </h2>
          <p className="text-[11px] text-muted">
            {t('community.achievements.badgeSubtitle')}
          </p>
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {achievementOrder.map((id) => {
            const meta = achievementMeta[id]
            const unlocked = profile.achievements.includes(id)
            const Icon = achievementIcons[meta.icon]
            return (
              <div
                key={id}
                className={cn(
                  'flex items-start gap-2 rounded-xl border p-3',
                  unlocked
                    ? 'border-border-subtle bg-surface'
                    : 'border-dashed border-border-subtle bg-surface-muted/30 opacity-70',
                )}
              >
                <span
                  className={cn(
                    'grid size-8 shrink-0 place-items-center rounded-lg',
                    unlocked ? 'bg-primary/10 text-primary' : 'bg-surface-muted text-muted',
                  )}
                >
                  <Icon className="size-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="flex items-center gap-1 text-[11px] font-bold text-foreground">
                    {unlocked ? <Check className="size-3 text-success" aria-hidden="true" /> : null}
                    {t(meta.titleKey)}
                  </p>
                  <p className="text-[10px] leading-relaxed text-muted">{t(meta.bodyKey)}</p>
                </div>
              </div>
            )
          })}
        </div>
        <p className="page-note">
          {t('community.achievements.demoNote')}
        </p>
      </section>
    </div>
  )
}

export function CommunityPage() {
  const { t } = useI18n()
  const { data } = useAppData()
  const [tab, setTab] = useState<CommunityTab>('creators')

  useSEO({
    title: `${t('community.eyebrow')} — SkillForge OS`,
    description: t('community.subtitle'),
  })

  const profiles = [...demoProfiles].sort((a, b) => b.xp - a.xp)
  const reviews = resolveReviews(data)

  return (
    <div className="page-shell max-w-7xl">
      <header className="page-header">
        <p className="page-eyebrow">
          {t('community.eyebrow')}
        </p>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <h1 className="page-title">
              {t('community.title')}
            </h1>
            <p className="page-lead">{t('community.subtitle')}</p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge tone="primary" withDot>
              {t('common.demo')}
            </Badge>
            <Badge tone="neutral">{t('community.local')}</Badge>
          </div>
        </div>
        <p className="page-note">
          {t('community.demoNote')}
        </p>
      </header>

      <Tabs
        items={[
          { id: 'creators', label: t('community.tabs.creators') },
          { id: 'leaderboard', label: t('community.tabs.leaderboard') },
          { id: 'reviews', label: t('community.tabs.reviews') },
          { id: 'achievements', label: t('community.tabs.achievements') },
        ]}
        value={tab}
        onChange={(id) => setTab(id as CommunityTab)}
        label={t('community.tabs.label')}
      >
        {tab === 'creators' ? (
          <section className="flex flex-col gap-3" aria-live="polite">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-foreground">
                  {t('community.creators.title')}
                </h2>
                <p className="text-[11px] text-muted">{t('community.creators.subtitle')}</p>
              </div>
              <Badge tone="neutral">
                {t('community.count.creators', { count: profiles.length })}
              </Badge>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {profiles.map((profile, index) => (
                <div
                  key={profile.id}
                  className="animate-fade-up"
                  style={{ animationDelay: `${Math.min(index, 8) * 60}ms` }}
                >
                  <ProfileCard profile={profile} />
                </div>
              ))}
            </div>
          </section>
        ) : null}

        {tab === 'leaderboard' ? (
          <section className="flex flex-col gap-3" aria-live="polite">
            <div>
              <h2 className="text-sm font-bold text-foreground">
                {t('community.leaderboard.title')}
              </h2>
              <p className="text-[11px] text-muted">{t('community.leaderboard.subtitle')}</p>
            </div>
            <Leaderboard profiles={profiles} />
          </section>
        ) : null}

        {tab === 'reviews' ? (
          <section className="flex flex-col gap-3" aria-live="polite">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-foreground">
                  {t('community.reviews.title')}
                </h2>
                <p className="text-[11px] text-muted">{t('community.reviews.subtitle')}</p>
              </div>
              <Badge tone="neutral">
                {t('community.count.reviews', { count: reviews.length })}
              </Badge>
            </div>
            <ReviewList
              reviews={reviews}
              showSkill
              emptyTitle={t('community.reviews.emptyTitle')}
              emptyBody={t('community.reviews.emptyBody')}
            />
          </section>
        ) : null}

        {tab === 'achievements' ? (
          <section className="flex flex-col gap-3" aria-live="polite">
            <div>
              <h2 className="text-sm font-bold text-foreground">
                {t('community.achievements.title')}
              </h2>
              <p className="text-[11px] text-muted">
                {t('community.achievements.subtitle')}
              </p>
            </div>
            <AchievementsPanel />
          </section>
        ) : null}
      </Tabs>
    </div>
  )
}
