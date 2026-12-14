import {
  Activity,
  BarChart3,
  BookMarked,
  Code2,
  Layers,
  MessageSquare,
  Sparkles,
  Star,
  Trophy,
  type LucideIcon,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { Badge } from '@/components/ui/Badge'
import { ButtonLink } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { ReviewList } from '@/features/community/ReviewList'
import { useCountUp } from '@/hooks/useCountUp'
import { useI18n } from '@/hooks/useI18n'
import { useSEO } from '@/hooks/useSEO'
import {
  categoryCounts,
  ratingHistogram,
  weeklyReviewCounts,
  type RatingBucket,
  type WeeklyPoint,
} from '@/lib/analytics'
import { formatDateShort, formatMonthDay, formatNumber } from '@/lib/i18n'
import { averageRating } from '@/lib/reviews'
import { categoryMeta } from '@/lib/taxonomy'
import { cn } from '@/lib/utils'
import { resolveLocalReviews, resolveReviews } from '@/store/appData'
import { useAppData } from '@/store/AppDataProvider'
import type { Locale } from '@/lib/i18n'

function MetricCard({
  icon: Icon,
  label,
  value,
  hint,
}: {
  readonly icon: LucideIcon
  readonly label: string
  readonly value: string
  readonly hint?: string
}) {
  return (
    <Card className="flex flex-col gap-2 p-4">
      <div className="flex items-center gap-2 text-muted">
        <Icon className="size-4" aria-hidden="true" />
        <span className="text-[10px] font-bold tracking-wide uppercase">{label}</span>
      </div>
      <span className="text-2xl font-black tabular-nums text-foreground">{value}</span>
      {hint ? <span className="text-[10px] text-muted">{hint}</span> : null}
    </Card>
  )
}

function ChartHeader({
  title,
  subtitle,
  badge,
}: {
  readonly title: string
  readonly subtitle: string
  readonly badge?: string
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div className="min-w-0">
        <h2 className="text-sm font-bold text-foreground">{title}</h2>
        <p className="text-[11px] text-muted">{subtitle}</p>
      </div>
      {badge ? <Badge tone="neutral">{badge}</Badge> : null}
    </div>
  )
}

function ActivityChart({
  points,
  locale,
  label,
  barLabel,
}: {
  readonly points: readonly WeeklyPoint[]
  readonly locale: Locale
  readonly label: string
  readonly barLabel: (count: number, date: string) => string
}) {
  const max = Math.max(1, ...points.map((point) => point.count))

  return (
    <div>
      <div className="flex h-44 items-end gap-1" aria-hidden="true">
        {points.map((point, index) => {
          const height = point.count === 0 ? 2 : Math.max(6, (point.count / max) * 100)
          return (
            <div key={point.startIso} className="flex h-full min-w-0 flex-1 flex-col justify-end gap-1">
              <span className="text-center text-[9px] font-semibold tabular-nums text-muted">
                {point.count > 0 ? point.count : ''}
              </span>
              <div
                className={cn(
                  'w-full rounded-t-md transition-[height] duration-500 ease-out',
                  point.count > 0 ? 'bg-primary/80' : 'bg-surface-muted',
                )}
                style={{ height: `${height}%` }}
              />
              <span className="truncate text-center text-[9px] text-muted">
                {index % 3 === 0 ? formatMonthDay(locale, point.startIso) : ''}
              </span>
            </div>
          )
        })}
      </div>
      <ul className="sr-only" aria-label={label}>
        {points.map((point) => (
          <li key={point.startIso}>{barLabel(point.count, point.startIso)}</li>
        ))}
      </ul>
    </div>
  )
}

function RatingChart({
  buckets,
  label,
  barLabel,
}: {
  readonly buckets: readonly RatingBucket[]
  readonly label: string
  readonly barLabel: (count: number, rating: number) => string
}) {
  const max = Math.max(1, ...buckets.map((bucket) => bucket.count))

  return (
    <div>
      <div className="flex h-40 items-end gap-2" aria-hidden="true">
        {buckets.map((bucket) => (
          <div key={bucket.rating} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
            <span className="text-[10px] font-semibold tabular-nums text-muted">
              {bucket.count > 0 ? bucket.count : '0'}
            </span>
            <div className="flex w-full flex-1 items-end">
              <div
                className={cn(
                  'w-full rounded-t-md transition-[height] duration-500 ease-out',
                  bucket.count > 0 ? 'bg-warning/80' : 'bg-surface-muted',
                )}
                style={{ height: `${bucket.count === 0 ? 2 : Math.max(6, (bucket.count / max) * 100)}%` }}
              />
            </div>
            <span className="flex items-center gap-0.5 text-[10px] font-semibold text-muted">
              {bucket.rating}
              <Star className="size-2.5 fill-warning text-warning" aria-hidden="true" />
            </span>
          </div>
        ))}
      </div>
      <ul className="sr-only" aria-label={label}>
        {buckets.map((bucket) => (
          <li key={bucket.rating}>{barLabel(bucket.count, bucket.rating)}</li>
        ))}
      </ul>
    </div>
  )
}

export function AnalyticsPage() {
  const { t, locale } = useI18n()
  const { skills, profile, data, savedIds, favoriteIds } = useAppData()
  const xp = useCountUp(profile.xp)

  useSEO({ title: `${t('analytics.eyebrow')} — SkillForge OS`, description: t('analytics.subtitle') })

  const published = skills.filter((skill) => skill.authorId === profile.id)
  const savedSkills = skills.filter((skill) => savedIds.has(skill.id))
  const favoriteSkills = skills.filter((skill) => favoriteIds.has(skill.id))
  const reviews = resolveReviews(data)
  const average = averageRating(reviews)
  const localReviews = resolveLocalReviews(data)
  const weekly = weeklyReviewCounts(localReviews)
  const weeklyTotal = weekly.reduce((sum, point) => sum + point.count, 0)
  const histogram = ratingHistogram(reviews)
  const categories = categoryCounts(savedSkills)
  const recentReviews = reviews.slice(0, 3)
  const recentPublished = [...data.localSkills]
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, 3)
  const categoryMax = Math.max(1, ...categories.map((entry) => entry.count))
  const categoryTotal = categories.reduce((sum, entry) => sum + entry.count, 0)

  return (
    <div className="page-shell max-w-7xl">
      <header className="page-header">
        <p className="page-eyebrow">
          {t('analytics.eyebrow')}
        </p>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <h1 className="page-title">{t('analytics.title')}</h1>
            <p className="page-lead">{t('analytics.subtitle')}</p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge tone="primary" withDot>
              {t('common.localOnly')}
            </Badge>
            <Badge tone="neutral">{t('common.demo')}</Badge>
          </div>
        </div>
        <p className="page-note">
          {t('analytics.demoNote')}
        </p>
      </header>

      <section
        aria-label={t('analytics.title')}
        className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6"
      >
        <MetricCard
          icon={Trophy}
          label={t('analytics.metric.xp')}
          value={formatNumber(locale, xp)}
        />
        <MetricCard
          icon={Sparkles}
          label={t('analytics.metric.reputation')}
          value={formatNumber(locale, profile.reputation)}
        />
        <MetricCard
          icon={Code2}
          label={t('analytics.metric.published')}
          value={formatNumber(locale, published.length)}
        />
        <MetricCard
          icon={BookMarked}
          label={t('analytics.metric.saved')}
          value={formatNumber(locale, savedSkills.length)}
        />
        <MetricCard
          icon={Layers}
          label={t('analytics.metric.vault')}
          value={formatNumber(locale, favoriteSkills.length)}
        />
        <MetricCard
          icon={Star}
          label={t('analytics.metric.average')}
          value={
            reviews.length > 0
              ? formatNumber(locale, average, {
                  minimumFractionDigits: 1,
                  maximumFractionDigits: 1,
                })
              : '—'
          }
          hint={
            reviews.length > 0
              ? t('analytics.metric.reviewCount', { count: reviews.length })
              : t('analytics.metric.noReviews')
          }
        />
      </section>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="flex animate-fade-up flex-col gap-4 p-4 lg:col-span-2">
          <ChartHeader
            title={t('analytics.charts.activity.title')}
            subtitle={t('analytics.charts.activity.subtitle')}
            badge={t('analytics.charts.activity.total', { count: weeklyTotal })}
          />
          <ActivityChart
            points={weekly}
            locale={locale}
            label={t('analytics.charts.activity.aria')}
            barLabel={(count, date) =>
              t('analytics.charts.activity.bar', {
                count,
                date: formatMonthDay(locale, date),
              })
            }
          />
          {weeklyTotal === 0 ? (
            <p className="rounded-xl border border-dashed border-border-subtle bg-surface-muted/30 px-3 py-2 text-[11px] text-muted">
              {t('analytics.charts.activity.empty')}
            </p>
          ) : null}
        </Card>

        <Card className="flex animate-fade-up flex-col gap-4 p-4" style={{ animationDelay: '100ms' }}>
          <ChartHeader
            title={t('analytics.charts.ratings.title')}
            subtitle={t('analytics.charts.ratings.subtitle')}
            badge={t('analytics.metric.reviewCount', { count: reviews.length })}
          />
          <RatingChart
            buckets={histogram}
            label={t('analytics.charts.ratings.aria')}
            barLabel={(count, rating) => t('analytics.charts.ratings.bar', { count, rating })}
          />
          <p className="text-[10px] text-muted">{t('analytics.charts.ratings.demoNote')}</p>
        </Card>

        <Card className="flex animate-fade-up flex-col gap-4 p-4 lg:col-span-3" style={{ animationDelay: '200ms' }}>
          <ChartHeader
            title={t('analytics.charts.categories.title')}
            subtitle={t('analytics.charts.categories.subtitle')}
            badge={
              categoryTotal > 0
                ? t('analytics.charts.categories.count', { count: categoryTotal })
                : undefined
            }
          />
          {categories.length > 0 ? (
            <ul className="grid gap-2 sm:grid-cols-2" aria-label={t('analytics.charts.categories.aria')}>
              {categories.map((entry) => {
                const meta = categoryMeta[entry.category]
                return (
                  <li key={entry.category} className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-foreground">
                        {t(meta.labelKey)}
                      </span>
                      <span className="text-[10px] tabular-nums text-muted">
                        {t('analytics.charts.categories.count', { count: entry.count })}
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-pill bg-surface-muted">
                      <div
                        className={cn('h-full rounded-pill transition-[width] duration-700', meta.bar)}
                        style={{ width: `${(entry.count / categoryMax) * 100}%` }}
                      />
                    </div>
                  </li>
                )
              })}
            </ul>
          ) : (
            <p className="rounded-xl border border-dashed border-border-subtle bg-surface-muted/30 px-3 py-4 text-center text-[11px] text-muted">
              {t('analytics.charts.categories.empty')}
            </p>
          )}
        </Card>
      </div>

      <section className="flex flex-col gap-3">
        <div>
          <h2 className="text-sm font-bold text-foreground">{t('analytics.recent.title')}</h2>
          <p className="text-[11px] text-muted">{t('analytics.recent.subtitle')}</p>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <Card className="flex flex-col gap-3 p-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-1.5 text-xs font-bold text-foreground">
                <MessageSquare className="size-4 text-muted" aria-hidden="true" />
                {t('analytics.recent.reviews')}
              </h3>
              <Badge tone="neutral">{recentReviews.length}</Badge>
            </div>
            <ReviewList
              reviews={recentReviews}
              showSkill
              emptyTitle={t('analytics.recent.reviewsEmpty')}
              emptyBody={t('community.reviews.subtitle')}
            />
          </Card>

          <Card className="flex flex-col gap-3 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-1.5 text-xs font-bold text-foreground">
                <BarChart3 className="size-4 text-muted" aria-hidden="true" />
                {t('analytics.recent.published')}
              </h3>
              <ButtonLink to="/my-skills" size="sm" variant="ghost">
                {t('analytics.recent.open')}
              </ButtonLink>
            </div>

            {recentPublished.length > 0 ? (
              <ul className="flex flex-col divide-y divide-border-subtle">
                {recentPublished.map((skill) => (
                  <li key={skill.id} className="flex items-center justify-between gap-3 py-2">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-foreground">
                        {skill.name[locale]}
                      </p>
                      <p className="text-[10px] text-muted">
                        {t(categoryMeta[skill.category].labelKey)} ·{' '}
                        {t('analytics.recent.version', { version: skill.version })}
                      </p>
                    </div>
                    <span className="shrink-0 text-[10px] text-muted">
                      {t('analytics.recent.updated', {
                        date: formatDateShort(locale, skill.updatedAt.slice(0, 10)),
                      })}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="flex flex-col items-center gap-1.5 rounded-xl border border-dashed border-border-subtle bg-surface-muted/30 px-3 py-6 text-center">
                <Activity className="size-5 text-muted" aria-hidden="true" />
                <p className="text-[11px] text-muted">{t('analytics.recent.publishedEmpty')}</p>
              </div>
            )}
          </Card>
        </div>
      </section>

      <p className="page-note">
        {t('analytics.localNote')} <Link to="/settings" className="font-bold text-primary hover:underline">{t('nav.settings')}</Link>
      </p>
    </div>
  )
}
