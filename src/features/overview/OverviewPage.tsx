import { Info, RotateCcw, Sparkles } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/EmptyState'
import { useToast } from '@/components/ui/Toast'
import { findProfile } from '@/data/demo'
import { DeleteSkillModal } from '@/features/overview/DeleteSkillModal'
import { EditSkillModal } from '@/features/overview/EditSkillModal'
import { LeaderboardCard } from '@/features/overview/LeaderboardCard'
import { LibraryCard } from '@/features/overview/LibraryCard'
import { RankCard } from '@/features/overview/RankCard'
import { SkillCard } from '@/features/overview/SkillCard'
import { SkillDetailModal } from '@/features/overview/SkillDetailModal'
import { useAppActions, useAppData } from '@/store/AppDataProvider'
import type { SkillPatch } from '@/store/appData'
import { useI18n } from '@/hooks/useI18n'
import { useSEO } from '@/hooks/useSEO'
import type { Skill } from '@/types/domain'

export function OverviewPage() {
  const { t, locale } = useI18n()
  const { profile, skills, savedIds, deletedCount } = useAppData()
  const { toggleLibrary, saveSkill, deleteSkill, restoreSkill, restoreAllSkills } = useAppActions()
  const showToast = useToast()

  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)

  useSEO({ title: `${t('nav.overview')} — SkillForge OS`, description: t('overview.subtitle') })

  const featured = useMemo(() => skills.filter((skill) => skill.featured).slice(0, 8), [skills])
  const visibleSavedCount = useMemo(
    () => skills.filter((skill) => savedIds.has(skill.id)).length,
    [skills, savedIds],
  )
  const featuredSavedCount = useMemo(
    () => featured.filter((skill) => savedIds.has(skill.id)).length,
    [featured, savedIds],
  )
  const selectedSkill = featured.find((skill) => skill.id === selectedId) ?? null
  const editingSkill = skills.find((skill) => skill.id === editingId) ?? null
  const deletingSkill = skills.find((skill) => skill.id === deletingId) ?? null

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

  function handleSave(patch: SkillPatch) {
    if (!editingSkill) return
    saveSkill(editingSkill.id, patch)
    setEditingId(null)
    showToast({
      message: t('overview.toast.updated', {
        name: patch.name?.[locale] ?? editingSkill.name[locale],
      }),
      tone: 'success',
    })
  }

  function handleDeleteConfirmed() {
    if (!deletingSkill) return
    const { id, name } = deletingSkill
    deleteSkill(id)
    setDeletingId(null)
    showToast({
      message: t('overview.toast.deleted', { name: name[locale] }),
      tone: 'danger',
      actionLabel: t('overview.toast.undo'),
      onAction: () => {
        restoreSkill(id)
        showToast({ message: t('overview.toast.restored'), tone: 'success' })
      },
    })
  }

  function handleRestoreAll() {
    restoreAllSkills()
    showToast({ message: t('overview.toast.restored'), tone: 'success' })
  }

  return (
    <div className="page-shell max-w-7xl">
      <header className="page-header">
        <p className="page-eyebrow">
          {t('overview.eyebrow')}
        </p>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <h1 className="page-title">
              {t('overview.greeting', { name: profile.displayName })}
            </h1>
            <p className="page-lead">{t('overview.subtitle')}</p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge tone="primary" withDot>
              {t('header.demo')}
            </Badge>
            <Badge tone="neutral">{t('common.localOnly')}</Badge>
          </div>
        </div>

        <p className="page-note">
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {t('overview.demoBanner')}
        </p>
      </header>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <RankCard profile={profile} className="sm:col-span-2" />
        <LeaderboardCard />
        <LibraryCard
          savedCount={visibleSavedCount}
          featuredSaved={featuredSavedCount}
          totalFeatured={featured.length}
          deletedCount={deletedCount}
          onRestore={handleRestoreAll}
        />
      </div>

      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-bold tracking-tight">
              <Sparkles className="size-4 text-primary" aria-hidden="true" />
              {t('overview.featured.title')}
            </h2>
            <p className="text-xs text-muted">{t('overview.featured.subtitle')}</p>
          </div>
          <Badge tone="neutral" className="tabular-nums">
            {t('overview.featured.count', { count: featured.length })}
          </Badge>
        </div>

        {featured.length > 0 ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {featured.map((skill, index) => {
              const author = findProfile(skill.authorId)
              if (!author) return null
              return (
                <div key={skill.id} className="animate-fade-up" style={{ animationDelay: `${index * 80}ms` }}>
                  <SkillCard
                    skill={skill}
                    author={author}
                    saved={savedIds.has(skill.id)}
                    onOpen={() => setSelectedId(skill.id)}
                    onToggleSaved={() => handleToggleSaved(skill)}
                    onEdit={() => setEditingId(skill.id)}
                    onDelete={() => setDeletingId(skill.id)}
                  />
                </div>
              )
            })}
          </div>
        ) : (
          <EmptyState
            icon={Sparkles}
            title={t('overview.empty.title')}
            description={t('overview.empty.body')}
            action={
              <Button onClick={handleRestoreAll}>
                <RotateCcw className="size-4" aria-hidden="true" />
                {t('overview.restoreDemo')}
              </Button>
            }
          />
        )}
      </section>

      <SkillDetailModal
        skill={selectedSkill}
        author={selectedSkill ? (findProfile(selectedSkill.authorId) ?? null) : null}
        saved={selectedSkill ? savedIds.has(selectedSkill.id) : false}
        onClose={() => setSelectedId(null)}
        onToggleSaved={() => {
          if (selectedSkill) handleToggleSaved(selectedSkill)
        }}
        onEdit={() => {
          if (!selectedSkill) return
          setEditingId(selectedSkill.id)
          setSelectedId(null)
        }}
        onDelete={() => {
          if (!selectedSkill) return
          setDeletingId(selectedSkill.id)
          setSelectedId(null)
        }}
      />

      <EditSkillModal
        skill={editingSkill}
        onClose={() => setEditingId(null)}
        onSave={handleSave}
      />

      <DeleteSkillModal
        skill={deletingSkill}
        onCancel={() => setDeletingId(null)}
        onConfirm={handleDeleteConfirmed}
      />
    </div>
  )
}
