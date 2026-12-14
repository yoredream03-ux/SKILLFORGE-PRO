import {
  Download,
  HardDrive,
  History,
  Languages,
  Palette,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react'
import { useRef, useState, type ChangeEvent } from 'react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Modal } from '@/components/ui/Modal'
import { Select } from '@/components/ui/Select'
import { useToast } from '@/components/ui/Toast'
import { useI18n } from '@/hooks/useI18n'
import { useMotion } from '@/hooks/useMotion'
import { useSEO } from '@/hooks/useSEO'
import { useTheme } from '@/hooks/useTheme'
import {
  deleteTimestampedBackup,
  listTimestampedBackups,
  readTimestampedBackup,
  removeTimestampedBackups,
  type TimestampedBackup,
} from '@/lib/backup'
import { downloadTextFile } from '@/lib/download'
import { formatDateShort, formatTime, type Locale, type TranslationKey } from '@/lib/i18n'
import type { MotionPreference } from '@/lib/motion/context'
import type { ThemePreference } from '@/lib/theme/context'
import {
  BUILDER_BACKUP_PREFIX,
  BUILDER_KEY,
  BUILDER_RECOVERY_KEY,
} from '@/features/builder/builderStore'
import {
  APP_DATA_BACKUP_PREFIX,
  APP_DATA_KEY,
  APP_DATA_RECOVERY_KEY,
  MAX_IMPORT_BYTES,
  backupAppData,
  exportAppData,
  resolveLocalReviews,
  validateAppDataImport,
  type AppData,
  type AppDataImportError,
} from '@/store/appData'
import { useAppActions, useAppData } from '@/store/AppDataProvider'

const IMPORT_ERROR_KEYS: Record<AppDataImportError, TranslationKey> = {
  empty: 'settings.data.importErrors.empty',
  json: 'settings.data.importErrors.json',
  version: 'settings.data.importErrors.version',
  shape: 'settings.data.importErrors.shape',
  size: 'settings.data.importErrors.size',
  limits: 'settings.data.importErrors.limits',
} as const

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function readFileText(file: File): Promise<string> {
  if (typeof file.text === 'function') return file.text()
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result ?? ''))
    reader.onerror = () => reject(new Error('read-failed'))
    reader.readAsText(file)
  })
}

export function SettingsPage() {
  const { t, locale, setLocale } = useI18n()
  const { theme, setTheme } = useTheme()
  const { motion, setMotion, reduceMotion } = useMotion()
  const { data, savedIds, skills } = useAppData()
  const { replaceData, resetData } = useAppActions()
  const showToast = useToast()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [importing, setImporting] = useState(false)
  const [pendingImport, setPendingImport] = useState<AppData | null>(null)
  const [pendingFile, setPendingFile] = useState<{ name: string; size: number } | null>(null)
  const [resetOpen, setResetOpen] = useState(false)
  const [restoreTarget, setRestoreTarget] = useState<TimestampedBackup | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<TimestampedBackup | null>(null)
  const [deleteAllOpen, setDeleteAllOpen] = useState(false)
  const [backups, setBackups] = useState<TimestampedBackup[]>(() =>
    typeof window === 'undefined'
      ? []
      : listTimestampedBackups(window.localStorage, APP_DATA_BACKUP_PREFIX),
  )

  function refreshBackups() {
    setBackups(listTimestampedBackups(window.localStorage, APP_DATA_BACKUP_PREFIX))
  }

  useSEO({ title: `${t('settings.eyebrow')} — SkillForge OS`, description: t('settings.subtitle') })

  function handleExport() {
    const date = new Date().toISOString().slice(0, 10)
    const ok = downloadTextFile(
      `skillforge-workspace-${date}.json`,
      exportAppData(data),
      'application/json;charset=utf-8',
    )
    showToast({
      message: ok ? t('settings.data.exportSuccess') : t('settings.data.exportFailed'),
      tone: ok ? 'success' : 'danger',
    })
  }

  async function handleImport(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    // Reset immediately so selecting the same file again still fires a change.
    event.target.value = ''
    if (!file) return

    if (file.size > MAX_IMPORT_BYTES) {
      showToast({ message: t('settings.data.importErrors.size'), tone: 'danger' })
      return
    }

    setImporting(true)
    try {
      const result = validateAppDataImport(await readFileText(file))
      if (!result.ok) {
        showToast({
          message: t(IMPORT_ERROR_KEYS[result.reason]),
          tone: 'danger',
        })
        return
      }

      setPendingImport(result.data)
      setPendingFile({ name: file.name, size: file.size })
    } catch {
      showToast({ message: t('settings.data.importErrors.json'), tone: 'danger' })
    } finally {
      setImporting(false)
    }
  }

  function handleConfirmImport() {
    if (!pendingImport) return

    const previous = data
    if (!backupAppData(window.localStorage, previous)) {
      showToast({ message: t('settings.data.backupFailed'), tone: 'danger' })
      return
    }

    if (!replaceData(pendingImport)) {
      showToast({ message: t('settings.data.saveFailed'), tone: 'danger' })
      return
    }

    setPendingImport(null)
    setPendingFile(null)
    refreshBackups()
    showToast({
      message: t('settings.data.importSuccess', {
        saved: pendingImport.library.saved.length,
        reviews: pendingImport.reviews.length,
      }),
      tone: 'success',
      actionLabel: t('common.undo'),
      onAction: () => {
        if (!replaceData(previous)) {
          showToast({ message: t('settings.data.saveFailed'), tone: 'danger' })
        }
      },
    })
  }

  function handleReset() {
    if (!resetData()) {
      showToast({ message: t('settings.data.saveFailed'), tone: 'danger' })
      return
    }

    try {
      window.localStorage.removeItem(BUILDER_KEY)
      // A reset is expected to leave no recoverable copies of the old data.
      window.localStorage.removeItem(APP_DATA_RECOVERY_KEY)
      window.localStorage.removeItem(BUILDER_RECOVERY_KEY)
      removeTimestampedBackups(window.localStorage, APP_DATA_BACKUP_PREFIX)
      removeTimestampedBackups(window.localStorage, BUILDER_BACKUP_PREFIX)
    } catch {
      /* private mode: nothing else to clear */
    }
    setResetOpen(false)
    refreshBackups()
    showToast({ message: t('settings.data.resetDone'), tone: 'success' })
  }

  function handleConfirmRestore() {
    if (!restoreTarget) return

    const raw = readTimestampedBackup(window.localStorage, restoreTarget.key)
    if (!raw) {
      setRestoreTarget(null)
      refreshBackups()
      showToast({ message: t('settings.data.restoreFailed'), tone: 'danger' })
      return
    }

    const result = validateAppDataImport(raw)
    if (!result.ok) {
      setRestoreTarget(null)
      refreshBackups()
      showToast({ message: t('settings.data.restoreInvalid'), tone: 'danger' })
      return
    }

    const previous = data
    if (!backupAppData(window.localStorage, previous)) {
      showToast({ message: t('settings.data.backupFailed'), tone: 'danger' })
      return
    }

    if (!replaceData(result.data)) {
      showToast({ message: t('settings.data.saveFailed'), tone: 'danger' })
      return
    }

    setRestoreTarget(null)
    refreshBackups()
    showToast({
      message: t('settings.data.restoreSuccess'),
      tone: 'success',
      actionLabel: t('common.undo'),
      onAction: () => {
        if (!replaceData(previous)) {
          showToast({ message: t('settings.data.saveFailed'), tone: 'danger' })
        }
      },
    })
  }

  function handleConfirmDeleteBackup() {
    if (!deleteTarget) return
    if (!deleteTimestampedBackup(window.localStorage, deleteTarget.key)) {
      setDeleteTarget(null)
      refreshBackups()
      showToast({ message: t('settings.data.deleteFailed'), tone: 'danger' })
      return
    }
    setDeleteTarget(null)
    refreshBackups()
    showToast({ message: t('settings.data.backupDeleted'), tone: 'info' })
  }

  function handleConfirmDeleteAllBackups() {
    const expected = backups.length
    const removed = removeTimestampedBackups(window.localStorage, APP_DATA_BACKUP_PREFIX)
    setDeleteAllOpen(false)
    refreshBackups()
    const complete = expected > 0 && removed === expected
    showToast({
      message: complete
        ? t('settings.data.backupsDeleted')
        : t('settings.data.deleteAllFailed'),
      tone: complete ? 'info' : 'danger',
    })
  }

  return (
    <div className="page-shell max-w-5xl">
      <header className="page-header">
        <p className="page-eyebrow">
          {t('settings.eyebrow')}
        </p>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <h1 className="page-title">{t('settings.title')}</h1>
            <p className="page-lead">{t('settings.subtitle')}</p>
          </div>
          <Badge tone="primary" withDot>
            {t('common.localOnly')}
          </Badge>
        </div>
      </header>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="flex flex-col gap-5 p-5">
          <div className="flex items-start gap-2.5">
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
              <Palette className="size-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-sm font-bold text-foreground">{t('settings.appearance.title')}</h2>
              <p className="text-[11px] text-muted">{t('settings.appearance.subtitle')}</p>
            </div>
          </div>

          <Select
            label={t('settings.theme.label')}
            value={theme}
            onChange={(event) => setTheme(event.target.value as ThemePreference)}
            hint={t('settings.theme.hint')}
            options={[
              { value: 'dark', label: t('settings.theme.dark') },
              { value: 'light', label: t('settings.theme.light') },
              { value: 'system', label: t('settings.theme.system') },
            ]}
          />

          <Select
            label={t('settings.language.label')}
            value={locale}
            onChange={(event) => setLocale(event.target.value as Locale)}
            hint={t('settings.language.hint')}
            options={[
              { value: 'en', label: t('settings.language.en') },
              { value: 'ar', label: t('settings.language.ar') },
            ]}
          />

          <div className="flex flex-col gap-2">
            <Select
              label={t('settings.motion.label')}
              value={motion}
              onChange={(event) => setMotion(event.target.value as MotionPreference)}
              hint={t('settings.motion.hint')}
              options={[
                { value: 'system', label: t('settings.motion.system') },
                { value: 'reduce', label: t('settings.motion.reduce') },
              ]}
            />
            <Badge tone={reduceMotion ? 'success' : 'neutral'} className="w-fit">
              {reduceMotion
                ? t('settings.motion.effectiveReduce')
                : t('settings.motion.effectiveFull')}
            </Badge>
          </div>

          <div className="flex items-center gap-1.5 text-[10px] text-muted">
            <Languages className="size-3.5" aria-hidden="true" />
            <span>
              {t('settings.language.en')} · {t('settings.language.ar')}
            </span>
          </div>
        </Card>

        <Card className="flex flex-col gap-4 p-5">
          <div className="flex items-start gap-2.5">
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-secondary/10 text-secondary">
              <HardDrive className="size-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-sm font-bold text-foreground">{t('settings.data.title')}</h2>
              <p className="text-[11px] text-muted">{t('settings.data.subtitle')}</p>
            </div>
          </div>

          <div className="flex flex-col gap-2 rounded-xl border border-border-subtle bg-surface-muted/30 p-3">
            <Button variant="secondary" size="sm" onClick={handleExport} className="w-fit">
              <Download className="size-4" aria-hidden="true" />
              {t('settings.data.export')}
            </Button>
            <p className="text-[10px] leading-relaxed text-muted">{t('settings.data.exportHint')}</p>
          </div>

          <div className="flex flex-col gap-2 rounded-xl border border-border-subtle bg-surface-muted/30 p-3">
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              className="sr-only"
              aria-label={t('settings.data.importLabel')}
              onChange={handleImport}
            />
            <Button
              variant="secondary"
              size="sm"
              isLoading={importing}
              onClick={() => fileInputRef.current?.click()}
              className="w-fit"
            >
              <Upload className="size-4" aria-hidden="true" />
              {t('settings.data.import')}
            </Button>
            <p className="text-[10px] leading-relaxed text-muted">{t('settings.data.importHint')}</p>
          </div>

          <div className="flex flex-col gap-2 rounded-xl border border-danger/30 bg-danger/5 p-3">
            <Button variant="danger" size="sm" onClick={() => setResetOpen(true)} className="w-fit">
              <RotateCcw className="size-4" aria-hidden="true" />
              {t('settings.data.reset')}
            </Button>
            <p className="text-[10px] leading-relaxed text-muted">{t('settings.data.resetHint')}</p>
          </div>
        </Card>
      </div>

      <Card className="flex flex-col gap-3 p-5">
        <div className="flex items-center gap-2">
          <Sparkles className="size-4 text-primary" aria-hidden="true" />
          <h2 className="text-sm font-bold text-foreground">{t('settings.storage.title')}</h2>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Badge tone="neutral">
            {t('analytics.metric.saved')}: {skills.filter((skill) => savedIds.has(skill.id)).length}
          </Badge>
          <Badge tone="neutral">
            {t('community.reviews.title')}: {resolveLocalReviews(data).length}
          </Badge>
          <Badge tone="neutral">
            {t('analytics.metric.published')}: {data.localSkills.length}
          </Badge>
        </div>
        <p className="text-[11px] leading-relaxed text-muted">
          {t('settings.storage.body', { key: APP_DATA_KEY })}
        </p>
        <p className="border-t border-border-subtle pt-3 text-[10px] text-muted">
          {t('settings.localNote')}
        </p>
      </Card>

      <Card className="flex flex-col gap-3 p-5">
        <div className="flex items-center gap-2">
          <History className="size-4 text-secondary" aria-hidden="true" />
          <h2 className="text-sm font-bold text-foreground">{t('settings.backups.title')}</h2>
        </div>
        <p className="text-[11px] leading-relaxed text-muted">{t('settings.backups.body')}</p>

        {backups.length === 0 ? (
          <p className="rounded-xl border border-border-subtle bg-surface-muted/30 p-3 text-[11px] text-muted">
            {t('settings.backups.empty')}
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {backups.map((entry) => (
              <li
                key={entry.key}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border-subtle bg-surface-muted/30 p-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-foreground">
                    {formatDateShort(locale, new Date(entry.timestamp).toISOString(), '—')} ·{' '}
                    {formatTime(locale, new Date(entry.timestamp))}
                  </p>
                  <p className="text-[10px] text-muted">{formatBytes(entry.bytes)}</p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setRestoreTarget(entry)}
                  >
                    {t('settings.backups.restore')}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setDeleteTarget(entry)}
                  >
                    <Trash2 className="size-4" aria-hidden="true" />
                    {t('settings.backups.delete')}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}

        {backups.length > 0 ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setDeleteAllOpen(true)}
            className="w-fit"
          >
            {t('settings.backups.deleteAll')}
          </Button>
        ) : null}
      </Card>

      <Modal
        open={pendingImport !== null}
        onClose={() => {
          setPendingImport(null)
          setPendingFile(null)
        }}
        title={t('settings.data.importConfirmTitle')}
        description={t('settings.data.importConfirmBody')}
        size="sm"
        closeLabel={t('common.close')}
        footer={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setPendingImport(null)
                setPendingFile(null)
              }}
            >
              {t('settings.data.importCancel')}
            </Button>
            <Button size="sm" onClick={handleConfirmImport}>
              {t('settings.data.importConfirm')}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-2 text-sm text-muted">
          <p className="font-semibold text-foreground">
            {t('settings.data.importConfirmSummary', {
              saved: pendingImport?.library.saved.length ?? 0,
              skills: pendingImport?.localSkills.length ?? 0,
              reviews: pendingImport?.reviews.length ?? 0,
            })}
          </p>
          {pendingFile ? (
            <p className="text-[11px] leading-relaxed">
              {t('settings.data.importFile', {
                name: pendingFile.name,
                size: formatBytes(pendingFile.size),
              })}
            </p>
          ) : null}
          <p className="text-[11px] leading-relaxed">{t('settings.data.importConfirmHint')}</p>
        </div>
      </Modal>

      <Modal
        open={restoreTarget !== null}
        onClose={() => setRestoreTarget(null)}
        title={t('settings.backups.restoreTitle')}
        description={t('settings.backups.restoreBody')}
        size="sm"
        closeLabel={t('common.close')}
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setRestoreTarget(null)}>
              {t('settings.data.importCancel')}
            </Button>
            <Button size="sm" onClick={handleConfirmRestore}>
              {t('settings.backups.restoreConfirm')}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-2 text-sm text-muted">
          {restoreTarget ? (
            <p className="font-semibold text-foreground">
              {formatDateShort(
                locale,
                new Date(restoreTarget.timestamp).toISOString(),
                '—',
              )}{' '}
              · {formatTime(locale, new Date(restoreTarget.timestamp))} ·{' '}
              {formatBytes(restoreTarget.bytes)}
            </p>
          ) : null}
          <p className="text-[11px] leading-relaxed">{t('settings.backups.restoreHint')}</p>
        </div>
      </Modal>

      <Modal
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title={t('settings.backups.deleteTitle')}
        description={t('settings.backups.deleteBody')}
        size="sm"
        closeLabel={t('common.close')}
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setDeleteTarget(null)}>
              {t('settings.data.importCancel')}
            </Button>
            <Button variant="danger" size="sm" onClick={handleConfirmDeleteBackup}>
              <Trash2 className="size-4" aria-hidden="true" />
              {t('settings.backups.deleteConfirm')}
            </Button>
          </>
        }
      >
        {deleteTarget ? (
          <p className="text-sm font-semibold text-foreground">
            {formatDateShort(locale, new Date(deleteTarget.timestamp).toISOString(), '—')} ·{' '}
            {formatTime(locale, new Date(deleteTarget.timestamp))} ·{' '}
            {formatBytes(deleteTarget.bytes)}
          </p>
        ) : null}
      </Modal>

      <Modal
        open={deleteAllOpen}
        onClose={() => setDeleteAllOpen(false)}
        title={t('settings.backups.deleteAllTitle')}
        description={t('settings.backups.deleteAllBody')}
        size="sm"
        closeLabel={t('common.close')}
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setDeleteAllOpen(false)}>
              {t('settings.data.importCancel')}
            </Button>
            <Button variant="danger" size="sm" onClick={handleConfirmDeleteAllBackups}>
              <Trash2 className="size-4" aria-hidden="true" />
              {t('settings.backups.deleteAllConfirm')}
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted">
          {t('settings.backups.count', { count: backups.length })}
        </p>
      </Modal>

      <Modal
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        title={t('settings.data.resetTitle')}
        description={t('settings.data.resetBody')}
        size="sm"
        closeLabel={t('common.close')}
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setResetOpen(false)}>
              {t('settings.data.resetCancel')}
            </Button>
            <Button variant="danger" size="sm" onClick={handleReset}>
              {t('settings.data.resetConfirm')}
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted">{t('settings.data.resetHint')}</p>
      </Modal>
    </div>
  )
}
