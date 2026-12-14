import { RotateCcw, SearchX, Sparkles, Star, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/EmptyState'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { Skeleton } from '@/components/ui/Skeleton'
import { Tabs } from '@/components/ui/Tabs'
import { useToast } from '@/components/ui/Toast'
import { findProfile } from '@/data/demo'
import { SkillCard } from '@/features/overview/SkillCard'
import { SkillDetailModal } from '@/features/overview/SkillDetailModal'
import { useI18n } from '@/hooks/useI18n'
import { useDebouncedValue } from '@/hooks/useDebouncedValue'
import { useSEO } from '@/hooks/useSEO'
import { buildSkillMarkdown, downloadTextFile } from '@/lib/download'
import { categoryMeta, categoryOrder } from '@/lib/taxonomy'
import { useAppActions, useAppData } from '@/store/AppDataProvider'
import type { CategoryId, Skill } from '@/types/domain'
import {
  filterSkills,
  sortSkills,
  type MarketplaceSort,
  type MarketplaceTab,
} from './filterSkills'

const sortOptions: readonly { value: MarketplaceSort; key: 'marketplace.sort.popular' | 'marketplace.sort.newest' | 'marketplace.sort.rating' }[] = [
  { value: 'popular', key: 'marketplace.sort.popular' },
  { value: 'newest', key: 'marketplace.sort.newest' },
  { value: 'rating', key: 'marketplace.sort.rating' },
]

const ratingOptions = [
  { value: '0', key: 'marketplace.filters.ratingAny' },
  { value: '4.5', key: 'marketplace.filters.rating45' },
  { value: '4', key: 'marketplace.filters.rating40' },
  { value: '3.5', key: 'marketplace.filters.rating35' },
] as const

export function MarketplacePage() {
  const { t, locale } = useI18n()
  const { skills, savedIds, favoriteIds } = useAppData()
  const { toggleLibrary, toggleFavorite } = useAppActions()
  const showToast = useToast()

  const [query, setQuery] = useState('')
  const debouncedQuery = useDebouncedValue(query, 250)
  const [category, setCategory] = useState<CategoryId | 'all'>('all')
  const [minRating, setMinRating] = useState(0)
  const [tab, setTab] = useState<MarketplaceTab>('all')
  const [sort, setSort] = useState<MarketplaceSort>('popular')
  const [selectedId, setSelectedId] = useState<string | null>(null)

  useSEO({ title: `${t('marketplace.eyebrow')} — SkillForge OS`, description: t('marketplace.subtitle') })

  const isPending = query !== debouncedQuery
  const visibleSkills = useMemo(
    () =>
      sortSkills(
        filterSkills(skills, favoriteIds, {
          query: debouncedQuery,
          category,
          minRating,
          tab,
        }),
        sort,
      ),
    [skills, favoriteIds, debouncedQuery, category, minRating, tab, sort],
  )

  const selectedSkill = skills.find((skill) => skill.id === selectedId) ?? null
  const activeFilterCount =
    (query.trim() ? 1 : 0) + (category !== 'all' ? 1 : 0) + (minRating > 0 ? 1 : 0)

  function resetView() {
    setQuery('')
    setCategory('all')
    setMinRating(0)
    setTab('all')
    setSort('popular')
  }

  function notifyToggleSaved(skill: Skill) {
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
    const markdown = buildSkillMarkdown(skill, author?.handle ?? '@local')
    const filename = `${skill.slug}-${skill.version}.md`
    const ok = downloadTextFile(filename, markdown)
    showToast({
      message: ok
        ? t('marketplace.toast.exported', { name: skill.name[locale] })
        : t('marketplace.toast.exportFailed'),
      tone: ok ? 'success' : 'danger',
    })
  }

  return (
    <div className="page-shell max-w-7xl">
      <header className="page-header">
        <p className="page-eyebrow">
          {t('marketplace.eyebrow')}
        </p>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <h1 className="page-title">{t('marketplace.title')}</h1>
            <p className="page-lead">{t('marketplace.subtitle')}</p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge tone="primary" withDot>
              {t('common.demo')}
            </Badge>
            <Badge tone="neutral">{t('marketplace.local')}</Badge>
          </div>
        </div>
        <p className="page-note">
          {t('marketplace.demoNote')}
        </p>
      </header>

      <Tabs
        items={[
          { id: 'all', label: t('marketplace.tabs.all') },
          { id: 'featured', label: t('marketplace.tabs.featured') },
          { id: 'trending', label: t('marketplace.tabs.trending') },
          { id: 'vault', label: t('marketplace.tabs.vault') },
        ]}
        value={tab}
        onChange={(id) => setTab(id as MarketplaceTab)}
        label={t('marketplace.tabs.label')}
      >
        <div className="flex flex-col gap-5">
          <section aria-label={t('marketplace.filters.label')} className="flex flex-col gap-3">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_12rem_12rem]">
              <div className="flex items-end gap-2">
                <Input
                  label={t('marketplace.search.label')}
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder={t('marketplace.search.placeholder')}
                  containerClassName="flex-1"
                  autoComplete="off"
                  enterKeyHint="search"
                />
                {query ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setQuery('')}
                    aria-label={t('marketplace.search.clear')}
                  >
                    <X className="size-4" aria-hidden="true" />
                  </Button>
                ) : null}
              </div>

              <Select
                label={t('marketplace.filters.rating')}
                value={String(minRating)}
                onChange={(event) => setMinRating(Number(event.target.value))}
                options={ratingOptions.map((option) => ({
                  value: option.value,
                  label: t(option.key),
                }))}
              />

              <Select
                label={t('marketplace.filters.sort')}
                value={sort}
                onChange={(event) => setSort(event.target.value as MarketplaceSort)}
                options={sortOptions.map((option) => ({
                  value: option.value,
                  label: t(option.key),
                }))}
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-semibold text-muted">
                {t('marketplace.filters.category')}
              </span>
              <div className="flex w-full flex-wrap gap-1.5">
                <button
                  type="button"
                  aria-pressed={category === 'all'}
                  onClick={() => setCategory('all')}
                  className={
                    category === 'all'
                      ? 'rounded-pill bg-primary px-2.5 py-1 text-[11px] font-bold text-primary-foreground'
                      : 'rounded-pill border border-border-subtle bg-surface px-2.5 py-1 text-[11px] font-semibold text-muted transition-colors hover:text-foreground'
                  }
                >
                  {t('marketplace.filters.allCategories')}
                </button>
                {categoryOrder.map((id) => (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={category === id}
                    onClick={() => setCategory(id)}
                    className={
                      category === id
                        ? 'rounded-pill bg-primary px-2.5 py-1 text-[11px] font-bold text-primary-foreground'
                        : 'rounded-pill border border-border-subtle bg-surface px-2.5 py-1 text-[11px] font-semibold text-muted transition-colors hover:text-foreground'
                    }
                  >
                    {t(categoryMeta[id].labelKey)}
                  </button>
                ))}
              </div>
            </div>

            {activeFilterCount > 0 ? (
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="neutral">
                  {t('marketplace.filters.active', { count: activeFilterCount })}
                </Badge>
                <Button variant="ghost" size="sm" onClick={resetView}>
                  <RotateCcw className="size-3.5" aria-hidden="true" />
                  {t('marketplace.filters.reset')}
                </Button>
              </div>
            ) : null}
          </section>

          <section className="flex flex-col gap-3" aria-busy={isPending || undefined}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-muted" aria-live="polite">
                {isPending
                  ? t('marketplace.results.loading')
                  : t('marketplace.results.count', { count: visibleSkills.length })}
              </p>
            </div>

            {isPending ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-hidden="true">
                {Array.from({ length: 6 }, (_, index) => (
                  <div key={index} className="rounded-card border border-border-subtle bg-surface p-4">
                    <Skeleton className="h-5 w-24" />
                    <Skeleton className="mt-3 h-5 w-3/4" />
                    <Skeleton className="mt-2 h-3 w-full" />
                    <Skeleton className="mt-2 h-3 w-2/3" />
                    <Skeleton className="mt-4 h-9 w-full" />
                  </div>
                ))}
              </div>
            ) : visibleSkills.length > 0 ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {visibleSkills.map((skill, index) => {
                  const author = findProfile(skill.authorId)
                  if (!author) return null
                  return (
                    <div
                      key={skill.id}
                      className="animate-fade-up"
                      style={{ animationDelay: `${Math.min(index, 10) * 50}ms` }}
                    >
                      <SkillCard
                        skill={skill}
                        author={author}
                        saved={savedIds.has(skill.id)}
                        favorited={favoriteIds.has(skill.id)}
                        onToggleFavorite={() => handleToggleFavorite(skill)}
                        onOpen={() => setSelectedId(skill.id)}
                        onToggleSaved={() => notifyToggleSaved(skill)}
                        showProgress={Boolean(skill.ownedByUser)}
                      />
                    </div>
                  )
                })}
              </div>
            ) : tab === 'vault' && activeFilterCount === 0 ? (
              <EmptyState
                icon={Star}
                title={t('marketplace.vault.title')}
                description={t('marketplace.vault.body')}
                action={
                  <Button onClick={resetView}>
                    <Sparkles className="size-4" aria-hidden="true" />
                    {t('marketplace.vault.action')}
                  </Button>
                }
              />
            ) : (
              <EmptyState
                icon={SearchX}
                title={t('marketplace.empty.title')}
                description={t('marketplace.empty.body')}
                action={
                  <Button onClick={resetView}>
                    <RotateCcw className="size-4" aria-hidden="true" />
                    {t('marketplace.filters.reset')}
                  </Button>
                }
              />
            )}

          </section>
        </div>
      </Tabs>

      <SkillDetailModal
        skill={selectedSkill}
        author={selectedSkill ? (findProfile(selectedSkill.authorId) ?? null) : null}
        saved={selectedSkill ? savedIds.has(selectedSkill.id) : false}
        favorited={selectedSkill ? favoriteIds.has(selectedSkill.id) : false}
        onClose={() => setSelectedId(null)}
        onToggleSaved={() => {
          if (selectedSkill) notifyToggleSaved(selectedSkill)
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
