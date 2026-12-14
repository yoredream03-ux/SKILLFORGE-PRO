import { BookmarkCheck, Library, Sparkles, Star } from 'lucide-react'
import { useState } from 'react'
import { Badge } from '@/components/ui/Badge'
import { ButtonLink } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/EmptyState'
import { Tabs } from '@/components/ui/Tabs'
import { useToast } from '@/components/ui/Toast'
import { findProfile } from '@/data/demo'
import { SkillCard } from '@/features/overview/SkillCard'
import { SkillDetailModal } from '@/features/overview/SkillDetailModal'
import { useI18n } from '@/hooks/useI18n'
import { useSEO } from '@/hooks/useSEO'
import { buildSkillMarkdown, downloadTextFile } from '@/lib/download'
import { useAppActions, useAppData } from '@/store/AppDataProvider'
import type { Skill } from '@/types/domain'

type LibraryTab = 'owned' | 'saved' | 'vault'

const EMPTY_KEYS = {
  owned: { title: 'library.empty.owned.title', body: 'library.empty.owned.body', icon: Sparkles },
  saved: { title: 'library.empty.saved.title', body: 'library.empty.saved.body', icon: BookmarkCheck },
  vault: { title: 'library.empty.vault.title', body: 'library.empty.vault.body', icon: Star },
} as const

export function MySkillsPage() {
  const { t, locale } = useI18n()
  const { skills, savedIds, favoriteIds } = useAppData()
  const { toggleLibrary, toggleFavorite } = useAppActions()
  const showToast = useToast()
  const [tab, setTab] = useState<LibraryTab>('owned')
  const [selectedId, setSelectedId] = useState<string | null>(null)

  useSEO({ title: `${t('library.eyebrow')} — SkillForge OS`, description: t('library.subtitle') })

  const collections: Record<LibraryTab, readonly Skill[]> = {
    owned: skills.filter((skill) => skill.ownedByUser),
    saved: skills.filter((skill) => savedIds.has(skill.id)),
    vault: skills.filter((skill) => favoriteIds.has(skill.id)),
  }

  const selectedSkill = skills.find((skill) => skill.id === selectedId) ?? null
  const visible = collections[tab]
  const empty = EMPTY_KEYS[tab]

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
    <div className="page-shell max-w-7xl">
      <header className="page-header">
        <p className="page-eyebrow">
          {t('library.eyebrow')}
        </p>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <h1 className="page-title">{t('library.title')}</h1>
            <p className="page-lead">{t('library.subtitle')}</p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge tone="primary" withDot>
              {t('common.demo')}
            </Badge>
            <Badge tone="neutral">{t('library.local')}</Badge>
          </div>
        </div>
        <p className="page-note">
          {t('library.demoNote')}
        </p>
      </header>

      <Tabs
        items={[
          { id: 'owned', label: `${t('library.tabs.owned')} (${collections.owned.length})` },
          { id: 'saved', label: `${t('library.tabs.saved')} (${collections.saved.length})` },
          { id: 'vault', label: `${t('library.tabs.vault')} (${collections.vault.length})` },
        ]}
        value={tab}
        onChange={(id) => setTab(id as LibraryTab)}
        label={t('library.tabs.label')}
      >
        <section className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold text-muted" aria-live="polite">
              {t('library.count', { count: visible.length })}
            </p>
            <p className="text-[10px] text-muted">{t('library.hint')}</p>
          </div>

          {visible.length > 0 ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {visible.map((skill, index) => {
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
                      onToggleSaved={() => handleToggleSaved(skill)}
                      showProgress={Boolean(skill.ownedByUser)}
                    />
                  </div>
                )
              })}
            </div>
          ) : (
            <EmptyState
              icon={empty.icon}
              title={t(empty.title)}
              description={t(empty.body)}
              action={
                <ButtonLink to="/marketplace">
                  <Library className="size-4" aria-hidden="true" />
                  {t('library.empty.action')}
                </ButtonLink>
              }
            />
          )}
        </section>
      </Tabs>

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
