import {
  AlertTriangle,
  Code2,
  Copy,
  Download,
  FilePlus2,
  FileText,
  Folder,
  FolderOpen,
  History,
  Lock,
  MoreHorizontal,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react'
import { useId, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Dropdown } from '@/components/ui/Dropdown'
import { Input } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { useToast } from '@/components/ui/Toast'
import { useI18n } from '@/hooks/useI18n'
import { useSEO } from '@/hooks/useSEO'
import {
  deleteTimestampedBackup,
  listTimestampedBackups,
  readTimestampedBackup,
  removeTimestampedBackups,
  type TimestampedBackup,
} from '@/lib/backup'
import { downloadTextFile } from '@/lib/download'
import { formatDateShort, formatTime } from '@/lib/i18n'
import { useAppActions, useAppData } from '@/store/AppDataProvider'
import {
  BUILDER_BACKUP_PREFIX,
  MAX_BUILDER_IMPORT_BYTES,
  SKILL_FILE,
  backupBuilderWorkspace,
  builderSkillToSkill,
  createFile,
  createSkill,
  deleteFile,
  deleteSkill,
  duplicateFile,
  duplicateSkill,
  exportWorkspace,
  isPublishedEqual,
  parseBuilderWorkspace,
  publishedSkillId,
  renameFile,
  selectFile,
  selectSkill,
  updateFileContent,
  updateSkillMeta,
  type BuilderMeta,
  type BuilderSkill,
  type BuilderWorkspace,
} from './builderStore'
import { EditorPanel } from './EditorPanel'
import { PreviewPanel } from './PreviewPanel'
import { useBuilderWorkspace } from './useBuilderWorkspace'

type NameDialogMode = 'new-skill' | 'new-file' | 'rename-file'

interface NameDialogState {
  readonly mode: NameDialogMode
  readonly initial: string
  readonly fileId?: string
}

type DeleteTarget = {
  readonly kind: 'skill' | 'file'
  readonly id: string
  readonly name: string
}

function skillName(skill: BuilderSkill, locale: 'en' | 'ar'): string {
  return skill.meta.name[locale] || skill.meta.name.en || 'Untitled skill'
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

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

interface ExplorerPanelProps {
  readonly workspace: BuilderWorkspace
  readonly activeSkill: BuilderSkill | null
  readonly activeFileId: string | null
  readonly query: string
  readonly onQueryChange: (value: string) => void
  readonly onSelectSkill: (skillId: string) => void
  readonly onSelectFile: (skillId: string, fileId: string) => void
  readonly onNewSkill: () => void
  readonly onNewFile: () => void
  readonly onDuplicateSkill: (skillId: string) => void
  readonly onDeleteSkill: (skill: BuilderSkill) => void
}

function ExplorerPanel({
  workspace,
  activeSkill,
  activeFileId,
  query,
  onQueryChange,
  onSelectSkill,
  onSelectFile,
  onNewSkill,
  onNewFile,
  onDuplicateSkill,
  onDeleteSkill,
}: ExplorerPanelProps) {
  const { t, locale } = useI18n()
  const search = query.trim().toLowerCase()

  const visibleSkills = workspace.skills.flatMap((skill) => {
    const name = skillName(skill, locale)
    const skillMatches =
      !search ||
      name.toLowerCase().includes(search) ||
      skill.meta.name.en.toLowerCase().includes(search) ||
      skill.meta.name.ar.toLowerCase().includes(search)
    const files = skillMatches
      ? skill.files
      : skill.files.filter((file) => file.name.toLowerCase().includes(search))
    if (search && !skillMatches && files.length === 0) return []
    return [{ skill, files }]
  })

  return (
    <aside className="flex min-w-0 flex-col gap-3 rounded-card border border-border-subtle bg-surface p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-bold text-foreground">
          <Code2 className="size-4" aria-hidden="true" />
          {t('builder.explorer.title')}
        </h2>
        <Badge tone="neutral">{workspace.skills.length}</Badge>
      </div>

      <Input
        label={t('builder.explorer.search')}
        type="search"
        value={query}
        onChange={(event) => onQueryChange(event.target.value)}
        placeholder={t('builder.explorer.searchPlaceholder')}
        autoComplete="off"
      />

      <div className="flex max-h-[30rem] min-h-40 flex-col gap-1 overflow-y-auto pe-1">
        {visibleSkills.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border-subtle p-3 text-xs text-muted">
            {workspace.skills.length === 0 ? t('builder.explorer.noSkills') : t('builder.explorer.empty')}
          </p>
        ) : (
          visibleSkills.map(({ skill, files }) => {
            const isActive = skill.id === activeSkill?.id
            const name = skillName(skill, locale)
            return (
              <div key={skill.id} className="flex flex-col gap-0.5">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onSelectSkill(skill.id)}
                    aria-expanded={isActive}
                    className={
                      isActive
                        ? 'flex min-w-0 flex-1 items-center gap-2 rounded-lg bg-primary/10 px-2 py-1.5 text-start text-xs font-bold text-primary'
                        : 'flex min-w-0 flex-1 items-center gap-2 rounded-lg px-2 py-1.5 text-start text-xs font-semibold text-foreground transition-colors hover:bg-surface-muted'
                    }
                  >
                    {isActive ? (
                      <FolderOpen className="size-4 shrink-0" aria-hidden="true" />
                    ) : (
                      <Folder className="size-4 shrink-0" aria-hidden="true" />
                    )}
                    <span className="truncate">{name}</span>
                    {skill.files.some((file) => file.name === SKILL_FILE) ? (
                      <Lock className="size-3 shrink-0 text-muted" aria-hidden="true" />
                    ) : null}
                  </button>
                  <Dropdown
                    label={t('builder.explorer.actions', { name })}
                    trigger={<MoreHorizontal className="size-4" aria-hidden="true" />}
                    items={[
                      {
                        label: t('builder.explorer.duplicateSkill'),
                        icon: Copy,
                        onClick: () => onDuplicateSkill(skill.id),
                      },
                      {
                        label: t('builder.explorer.deleteSkill'),
                        icon: Trash2,
                        onClick: () => onDeleteSkill(skill),
                      },
                    ]}
                  />
                </div>

                {isActive || (search && files.length > 0)
                  ? files.map((file) => {
                      const current = isActive && file.id === activeFileId
                      return (
                        <button
                          key={file.id}
                          type="button"
                          onClick={() => onSelectFile(skill.id, file.id)}
                          aria-current={current ? 'true' : undefined}
                          className={
                            current
                              ? 'flex min-w-0 items-center gap-2 rounded-lg bg-surface-muted ps-7 pe-2 py-1 text-start text-[11px] font-semibold text-foreground'
                              : 'flex min-w-0 items-center gap-2 rounded-lg ps-7 pe-2 py-1 text-start text-[11px] text-muted transition-colors hover:bg-surface-muted hover:text-foreground'
                          }
                        >
                          <FileText className="size-3.5 shrink-0" aria-hidden="true" />
                          <span className="truncate">{file.name}</span>
                        </button>
                      )
                    })
                  : null}
              </div>
            )
          })
        )}
      </div>

      <div className="flex flex-col gap-2 border-t border-border-subtle pt-3">
        <Button size="sm" onClick={onNewSkill}>
          <Plus className="size-4" aria-hidden="true" />
          {t('builder.explorer.newSkill')}
        </Button>
        <Button size="sm" variant="secondary" onClick={onNewFile} disabled={!activeSkill}>
          <FilePlus2 className="size-4" aria-hidden="true" />
          {t('builder.explorer.newFile')}
        </Button>
        {activeSkill ? (
          <p className="text-[10px] text-muted">
            {t('builder.explorer.files', { count: activeSkill.files.length })}
          </p>
        ) : null}
      </div>
    </aside>
  )
}

interface NameDialogProps {
  readonly open: boolean
  readonly title: string
  readonly description: string
  readonly label: string
  readonly initialValue: string
  readonly placeholder: string
  readonly confirmLabel: string
  readonly errorText: string
  readonly onSubmit: (value: string) => void
  readonly onClose: () => void
}

function NameDialog({
  open,
  title,
  description,
  label,
  initialValue,
  placeholder,
  confirmLabel,
  errorText,
  onSubmit,
  onClose,
}: NameDialogProps) {
  const { t } = useI18n()
  const formId = useId()
  const [value, setValue] = useState(initialValue)
  const [error, setError] = useState(false)

  // Reset each time the dialog opens.
  const [wasOpen, setWasOpen] = useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) {
      setValue(initialValue)
      setError(false)
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (value.trim().length < 2) {
      setError(true)
      return
    }
    onSubmit(value.trim())
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      closeLabel={t('common.close')}
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t('builder.delete.cancel')}
          </Button>
          <Button type="submit" form={formId}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={handleSubmit} noValidate>
        <Input
          label={label}
          value={value}
          onChange={(event) => {
            setValue(event.target.value)
            setError(false)
          }}
          placeholder={placeholder}
          error={error ? errorText : undefined}
          maxLength={80}
        />
      </form>
    </Modal>
  )
}

interface DeleteDialogProps {
  readonly target: DeleteTarget | null
  readonly onCancel: () => void
  readonly onConfirm: () => void
}

function DeleteDialog({ target, onCancel, onConfirm }: DeleteDialogProps) {
  const { t } = useI18n()
  if (!target) return null

  return (
    <Modal
      open
      onClose={onCancel}
      title={t('builder.delete.title', { name: target.name })}
      closeLabel={t('common.close')}
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onCancel}>
            {t('builder.delete.cancel')}
          </Button>
          <Button variant="danger" onClick={onConfirm}>
            <Trash2 className="size-4" aria-hidden="true" />
            {t('builder.delete.confirm')}
          </Button>
        </>
      }
    >
      <p className="text-sm leading-relaxed text-foreground">
        {target.kind === 'skill'
          ? t('builder.delete.skillBody')
          : t('builder.delete.fileBody', { name: target.name })}
      </p>
    </Modal>
  )
}

export function BuilderPage() {
  const { t, locale } = useI18n()
  const { skills, profile } = useAppData()
  const { publishLocalSkill, removeLocalSkill } = useAppActions()
  const showToast = useToast()
  const {
    workspace,
    activeSkill,
    activeFile,
    saveStatus,
    loadStatus,
    recoveryRaw,
    setWorkspace,
    replaceWorkspace,
    retrySave,
    dismissLoadWarning,
  } = useBuilderWorkspace()
  const importRef = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState('')
  const [nameDialog, setNameDialog] = useState<NameDialogState | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null)
  const [pendingImport, setPendingImport] = useState<BuilderWorkspace | null>(null)
  const [pendingFile, setPendingFile] = useState<{ name: string; size: number } | null>(null)
  const [restoreTarget, setRestoreTarget] = useState<TimestampedBackup | null>(null)
  const [backupDeleteTarget, setBackupDeleteTarget] = useState<TimestampedBackup | null>(null)
  const [deleteAllBackupsOpen, setDeleteAllBackupsOpen] = useState(false)
  const [backups, setBackups] = useState<TimestampedBackup[]>(() =>
    typeof window === 'undefined'
      ? []
      : listTimestampedBackups(window.localStorage, BUILDER_BACKUP_PREFIX),
  )

  function refreshBackups() {
    setBackups(listTimestampedBackups(window.localStorage, BUILDER_BACKUP_PREFIX))
  }

  useSEO({
    title: `${t('builder.eyebrow')} — SkillForge OS`,
    description: t('builder.subtitle'),
  })

  const published = activeSkill
    ? skills.find((skill) => skill.id === publishedSkillId(activeSkill.id))
    : undefined
  const dirty = activeSkill ? !isPublishedEqual(activeSkill, published) : false
  const canSave = Boolean(
    activeSkill &&
      activeSkill.meta.name.en.trim().length >= 2 &&
      activeSkill.files.some((file) => file.name === SKILL_FILE),
  )

  function notify(message: string, tone: 'success' | 'danger' | 'info' = 'success') {
    showToast({ message, tone })
  }

  function handleSave() {
    if (!activeSkill || !canSave) {
      notify(t('builder.editor.saveError'), 'danger')
      return
    }
    publishLocalSkill(builderSkillToSkill(activeSkill, profile.id))
    notify(t('builder.editor.savedToast', { name: skillName(activeSkill, locale) }))
  }

  function handleSelectSkill(skillId: string) {
    setWorkspace((current) => selectSkill(current, skillId))
  }

  function handleSelectFile(skillId: string, fileId: string) {
    setWorkspace((current) => selectFile(current, skillId, fileId))
  }

  function handleChangeContent(content: string) {
    if (!activeSkill || !activeFile) return
    setWorkspace((current) =>
      updateFileContent(current, activeSkill.id, activeFile.id, content),
    )
  }

  function handleUpdateMeta(patch: Partial<BuilderMeta>) {
    if (!activeSkill) return
    setWorkspace((current) => updateSkillMeta(current, activeSkill.id, patch))
  }

  function handleDuplicateSkill(skillId: string) {
    const next = duplicateSkill(workspace, skillId)
    const copy = next.skills.find((skill) => skill.id === next.activeSkillId)
    setWorkspace(() => next)
    if (copy) notify(t('builder.toast.skillDuplicated', { name: skillName(copy, locale) }))
  }

  function handleDuplicateFile() {
    if (!activeSkill || !activeFile) return
    const next = duplicateFile(workspace, activeSkill.id, activeFile.id)
    const nextSkill = next.skills.find((skill) => skill.id === activeSkill.id)
    const file = nextSkill?.files.find((entry) => entry.id === nextSkill.activeFileId)
    setWorkspace(() => next)
    if (file) notify(t('builder.toast.fileDuplicated', { name: file.name }))
  }

  function handleNameSubmit(value: string) {
    if (!nameDialog) return
    const mode = nameDialog.mode

    if (mode === 'new-skill') {
      const next = createSkill(workspace, value)
      const created = next.skills.find((skill) => skill.id === next.activeSkillId)
      setWorkspace(() => next)
      setNameDialog(null)
      if (created) notify(t('builder.toast.newSkill', { name: skillName(created, locale) }))
      return
    }

    if (!activeSkill) {
      setNameDialog(null)
      return
    }

    if (mode === 'new-file') {
      const next = createFile(workspace, activeSkill.id, value)
      const nextSkill = next.skills.find((skill) => skill.id === activeSkill.id)
      const created = nextSkill?.files.find((file) => file.id === nextSkill.activeFileId)
      setWorkspace(() => next)
      setNameDialog(null)
      if (created) notify(t('builder.toast.newFile', { name: created.name }))
      return
    }

    if (mode === 'rename-file' && nameDialog.fileId) {
      const next = renameFile(workspace, activeSkill.id, nameDialog.fileId, value)
      const renamed = next.skills
        .find((skill) => skill.id === activeSkill.id)
        ?.files.find((file) => file.id === nameDialog.fileId)
      setWorkspace(() => next)
      setNameDialog(null)
      if (renamed && renamed.name !== activeFile?.name) {
        notify(t('builder.toast.fileRenamed', { name: renamed.name }))
      }
    }
  }

  function handleConfirmDelete() {
    if (!deleteTarget) return

    if (deleteTarget.kind === 'skill') {
      const next = deleteSkill(workspace, deleteTarget.id)
      setWorkspace(() => next)
      removeLocalSkill(publishedSkillId(deleteTarget.id))
      notify(t('builder.toast.skillDeleted', { name: deleteTarget.name }), 'info')
      setDeleteTarget(null)
      return
    }

    if (!activeSkill) {
      setDeleteTarget(null)
      return
    }

    const next = deleteFile(workspace, activeSkill.id, deleteTarget.id)
    if (next === workspace) {
      notify(t('builder.toast.protected'), 'danger')
    } else {
      setWorkspace(() => next)
      notify(t('builder.toast.fileDeleted', { name: deleteTarget.name }), 'info')
    }
    setDeleteTarget(null)
  }

  function handleExport() {
    const ok = downloadTextFile(
      'skillforge-builder-workspace.json',
      exportWorkspace(workspace),
      'application/json;charset=utf-8',
    )
    notify(
      ok ? t('builder.export.success') : t('builder.export.failed'),
      ok ? 'success' : 'danger',
    )
  }

  async function handleImport(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    if (file.size > MAX_BUILDER_IMPORT_BYTES) {
      notify(t('builder.import.tooLarge'), 'danger')
      return
    }

    let raw = ''
    try {
      raw = await readFileText(file)
    } catch {
      notify(t('builder.import.invalid'), 'danger')
      return
    }

    const parsed = parseBuilderWorkspace(raw)
    if (!parsed) {
      notify(t('builder.import.invalid'), 'danger')
      return
    }

    setPendingImport(parsed)
    setPendingFile({ name: file.name, size: file.size })
  }

  function handleConfirmImport() {
    if (!pendingImport) return

    const previous = workspace
    if (!backupBuilderWorkspace(window.localStorage, previous)) {
      notify(t('builder.import.backupFailed'), 'danger')
      return
    }

    if (!replaceWorkspace(pendingImport)) {
      notify(t('builder.import.saveFailed'), 'danger')
      return
    }

    setPendingImport(null)
    setPendingFile(null)
    refreshBackups()
    showToast({
      message: t('builder.import.success', { count: pendingImport.skills.length }),
      tone: 'success',
      actionLabel: t('common.undo'),
      onAction: () => {
        if (!replaceWorkspace(previous)) {
          notify(t('builder.import.saveFailed'), 'danger')
        }
      },
    })
  }

  function handleConfirmRestore() {
    if (!restoreTarget) return

    const raw = readTimestampedBackup(window.localStorage, restoreTarget.key)
    const parsed = raw ? parseBuilderWorkspace(raw) : null
    if (!parsed) {
      setRestoreTarget(null)
      refreshBackups()
      notify(t('builder.backups.restoreInvalid'), 'danger')
      return
    }

    const previous = workspace
    if (!backupBuilderWorkspace(window.localStorage, previous)) {
      notify(t('builder.import.backupFailed'), 'danger')
      return
    }

    if (!replaceWorkspace(parsed)) {
      notify(t('builder.import.saveFailed'), 'danger')
      return
    }

    setRestoreTarget(null)
    refreshBackups()
    showToast({
      message: t('builder.backups.restoreSuccess', { count: parsed.skills.length }),
      tone: 'success',
      actionLabel: t('common.undo'),
      onAction: () => {
        if (!replaceWorkspace(previous)) {
          notify(t('builder.import.saveFailed'), 'danger')
        }
      },
    })
  }

  function handleConfirmDeleteBackup() {
    if (!backupDeleteTarget) return
    if (!deleteTimestampedBackup(window.localStorage, backupDeleteTarget.key)) {
      setBackupDeleteTarget(null)
      refreshBackups()
      notify(t('builder.backups.deleteFailed'), 'danger')
      return
    }
    setBackupDeleteTarget(null)
    refreshBackups()
    notify(t('builder.backups.deleted'), 'info')
  }

  function handleConfirmDeleteAllBackups() {
    const expected = backups.length
    const removed = removeTimestampedBackups(window.localStorage, BUILDER_BACKUP_PREFIX)
    setDeleteAllBackupsOpen(false)
    refreshBackups()
    const complete = expected > 0 && removed === expected
    notify(
      complete ? t('builder.backups.deletedAll') : t('builder.backups.deleteAllFailed'),
      complete ? 'info' : 'danger',
    )
  }

  function handleExportMarkdown() {
    if (!activeSkill || !activeFile) return
    const ok = downloadTextFile(activeFile.name, activeFile.content)
    notify(
      ok
        ? t('builder.markdown.exported', { name: activeFile.name })
        : t('builder.export.failed'),
      ok ? 'success' : 'danger',
    )
  }

  function openRenameFile() {
    if (!activeFile) return
    if (activeFile.name === SKILL_FILE) {
      notify(t('builder.toast.protected'), 'danger')
      return
    }
    setNameDialog({
      mode: 'rename-file',
      initial: activeFile.name,
      fileId: activeFile.id,
    })
  }

  function openDeleteFile() {
    if (!activeSkill || !activeFile) return
    if (activeFile.name === SKILL_FILE) {
      notify(t('builder.toast.protected'), 'danger')
      return
    }
    if (activeSkill.files.length <= 1) {
      notify(t('builder.toast.lastFile'), 'danger')
      return
    }
    setDeleteTarget({ kind: 'file', id: activeFile.id, name: activeFile.name })
  }

  const dialogCopy = nameDialog
    ? nameDialog.mode === 'new-skill'
      ? {
          title: t('builder.newSkill.title'),
          description: t('builder.newSkill.description'),
          label: t('builder.newSkill.name'),
          placeholder: t('builder.newSkill.namePlaceholder'),
          confirm: t('builder.newSkill.create'),
          error: t('builder.newSkill.error'),
        }
      : nameDialog.mode === 'new-file'
        ? {
            title: t('builder.newFile.title'),
            description: t('builder.newFile.description', {
              name: activeSkill ? skillName(activeSkill, locale) : '',
            }),
            label: t('builder.newFile.name'),
            placeholder: t('builder.newFile.namePlaceholder'),
            confirm: t('builder.newFile.create'),
            error: t('builder.newFile.error'),
          }
        : {
            title: t('builder.renameFile.title'),
            description: '',
            label: t('builder.renameFile.name'),
            placeholder: 'notes.md',
            confirm: t('builder.renameFile.save'),
            error: t('builder.newFile.error'),
          }
    : null

  return (
    <div className="page-shell max-w-[1600px]">
      <header className="page-header">
        <p className="page-eyebrow">
          {t('builder.eyebrow')}
        </p>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <h1 className="page-title">{t('builder.title')}</h1>
            <p className="page-lead">{t('builder.subtitle')}</p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge tone="primary" withDot>
              {t('common.demo')}
            </Badge>
            <Badge tone="neutral">{t('builder.local')}</Badge>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={() => setNameDialog({ mode: 'new-skill', initial: '' })}>
            <Plus className="size-4" aria-hidden="true" />
            {t('builder.explorer.newSkill')}
          </Button>
          <Button variant="secondary" onClick={() => importRef.current?.click()}>
            <Upload className="size-4" aria-hidden="true" />
            {t('builder.import')}
          </Button>
          <Button variant="secondary" onClick={handleExport}>
            <Download className="size-4" aria-hidden="true" />
            {t('builder.export')}
          </Button>
          <input
            ref={importRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImport}
            aria-label={t('builder.import')}
            className="sr-only"
          />
        </div>

        <p className="page-note">
          {t('builder.demoNote')}
        </p>
      </header>

      {saveStatus === 'error' ? (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-xl border border-danger/40 bg-danger/10 p-3 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 size-5 shrink-0 text-danger" aria-hidden="true" />
            <div>
              <p className="text-sm font-bold text-foreground">{t('builder.autosave.error')}</p>
              <p className="text-[11px] leading-relaxed text-muted">
                {t('builder.autosave.errorBody')}
              </p>
            </div>
          </div>
          <Button
            variant="secondary"
            size="sm"
            className="w-fit shrink-0"
            onClick={() => {
              if (retrySave()) {
                notify(t('builder.autosave.retried'))
              } else {
                notify(t('builder.autosave.retryFailed'), 'danger')
              }
            }}
          >
            {t('builder.autosave.retry')}
          </Button>
        </div>
      ) : null}

      {(loadStatus === 'corrupt' || loadStatus === 'version') && recoveryRaw ? (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-xl border border-warning/40 bg-warning/10 p-3 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 size-5 shrink-0 text-warning" aria-hidden="true" />
            <div>
              <p className="text-sm font-bold text-foreground">{t('builder.recovery.title')}</p>
              <p className="text-[11px] leading-relaxed text-muted">
                {t('builder.recovery.body')}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                const ok = downloadTextFile(
                  `skillforge-builder-recovery-${new Date().toISOString().slice(0, 10)}.json`,
                  recoveryRaw,
                  'application/json;charset=utf-8',
                )
                notify(
                  ok ? t('builder.export.success') : t('builder.export.failed'),
                  ok ? 'success' : 'danger',
                )
              }}
            >
              <Download className="size-4" aria-hidden="true" />
              {t('builder.recovery.export')}
            </Button>
            <Button variant="ghost" size="sm" onClick={dismissLoadWarning}>
              {t('builder.recovery.dismiss')}
            </Button>
          </div>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[17rem_minmax(0,1fr)_minmax(0,1fr)] lg:items-start">
        <ExplorerPanel
          workspace={workspace}
          activeSkill={activeSkill}
          activeFileId={activeFile?.id ?? null}
          query={query}
          onQueryChange={setQuery}
          onSelectSkill={handleSelectSkill}
          onSelectFile={handleSelectFile}
          onNewSkill={() => setNameDialog({ mode: 'new-skill', initial: '' })}
          onNewFile={() => setNameDialog({ mode: 'new-file', initial: '' })}
          onDuplicateSkill={handleDuplicateSkill}
          onDeleteSkill={(skill) => setDeleteTarget({ kind: 'skill', id: skill.id, name: skillName(skill, locale) })}
        />

        <EditorPanel
          skill={activeSkill}
          file={activeFile}
          published={Boolean(published)}
          dirty={dirty}
          canSave={canSave}
          onSave={handleSave}
          onChangeContent={handleChangeContent}
          onUpdateMeta={handleUpdateMeta}
          onRenameFile={openRenameFile}
          onDuplicateFile={handleDuplicateFile}
          onDeleteFile={openDeleteFile}
          onExportMarkdown={handleExportMarkdown}
        />

        <PreviewPanel skill={activeSkill} file={activeFile} />
      </div>

      <Card className="flex flex-col gap-3 p-5">
        <div className="flex items-center gap-2">
          <History className="size-4 text-secondary" aria-hidden="true" />
          <h2 className="text-sm font-bold text-foreground">{t('builder.backups.title')}</h2>
        </div>
        <p className="text-[11px] leading-relaxed text-muted">{t('builder.backups.body')}</p>

        {backups.length === 0 ? (
          <p className="rounded-xl border border-border-subtle bg-surface-muted/30 p-3 text-[11px] text-muted">
            {t('builder.backups.empty')}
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
                    {t('builder.backups.restore')}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setBackupDeleteTarget(entry)}
                  >
                    <Trash2 className="size-4" aria-hidden="true" />
                    {t('builder.backups.delete')}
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
            onClick={() => setDeleteAllBackupsOpen(true)}
            className="w-fit"
          >
            {t('builder.backups.deleteAll')}
          </Button>
        ) : null}
      </Card>

      {nameDialog && dialogCopy ? (
        <NameDialog
          open
          title={dialogCopy.title}
          description={dialogCopy.description}
          label={dialogCopy.label}
          initialValue={nameDialog.initial}
          placeholder={dialogCopy.placeholder}
          confirmLabel={dialogCopy.confirm}
          errorText={dialogCopy.error}
          onSubmit={handleNameSubmit}
          onClose={() => setNameDialog(null)}
        />
      ) : null}

      <DeleteDialog
        target={deleteTarget}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />

      <Modal
        open={pendingImport !== null}
        onClose={() => {
          setPendingImport(null)
          setPendingFile(null)
        }}
        title={t('builder.import.confirmTitle')}
        description={t('builder.import.confirmBody')}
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
              {t('builder.import.cancel')}
            </Button>
            <Button size="sm" onClick={handleConfirmImport}>
              {t('builder.import.confirm')}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-2 text-sm text-muted">
          <p className="font-semibold text-foreground">
            {t('builder.import.confirmSummary', {
              skills: pendingImport?.skills.length ?? 0,
              files:
                pendingImport?.skills.reduce((sum, skill) => sum + skill.files.length, 0) ?? 0,
            })}
          </p>
          {pendingFile ? (
            <p className="text-[11px] leading-relaxed">
              {t('builder.import.file', {
                name: pendingFile.name,
                size: formatBytes(pendingFile.size),
              })}
            </p>
          ) : null}
          <p className="text-[11px] leading-relaxed">{t('builder.import.confirmHint')}</p>
        </div>
      </Modal>

      <Modal
        open={restoreTarget !== null}
        onClose={() => setRestoreTarget(null)}
        title={t('builder.backups.restoreTitle')}
        description={t('builder.backups.restoreBody')}
        size="sm"
        closeLabel={t('common.close')}
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setRestoreTarget(null)}>
              {t('builder.import.cancel')}
            </Button>
            <Button size="sm" onClick={handleConfirmRestore}>
              {t('builder.backups.restoreConfirm')}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-2 text-sm text-muted">
          {restoreTarget ? (
            <p className="font-semibold text-foreground">
              {formatDateShort(locale, new Date(restoreTarget.timestamp).toISOString(), '—')}{' '}
              · {formatTime(locale, new Date(restoreTarget.timestamp))} ·{' '}
              {formatBytes(restoreTarget.bytes)}
            </p>
          ) : null}
          <p className="text-[11px] leading-relaxed">{t('builder.backups.restoreHint')}</p>
        </div>
      </Modal>

      <Modal
        open={backupDeleteTarget !== null}
        onClose={() => setBackupDeleteTarget(null)}
        title={t('builder.backups.deleteTitle')}
        description={t('builder.backups.deleteBody')}
        size="sm"
        closeLabel={t('common.close')}
        footer={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setBackupDeleteTarget(null)}
            >
              {t('builder.import.cancel')}
            </Button>
            <Button variant="danger" size="sm" onClick={handleConfirmDeleteBackup}>
              <Trash2 className="size-4" aria-hidden="true" />
              {t('builder.backups.deleteConfirm')}
            </Button>
          </>
        }
      >
        {backupDeleteTarget ? (
          <p className="text-sm font-semibold text-foreground">
            {formatDateShort(
              locale,
              new Date(backupDeleteTarget.timestamp).toISOString(),
              '—',
            )}{' '}
            · {formatTime(locale, new Date(backupDeleteTarget.timestamp))} ·{' '}
            {formatBytes(backupDeleteTarget.bytes)}
          </p>
        ) : null}
      </Modal>

      <Modal
        open={deleteAllBackupsOpen}
        onClose={() => setDeleteAllBackupsOpen(false)}
        title={t('builder.backups.deleteAllTitle')}
        description={t('builder.backups.deleteAllBody')}
        size="sm"
        closeLabel={t('common.close')}
        footer={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setDeleteAllBackupsOpen(false)}
            >
              {t('builder.import.cancel')}
            </Button>
            <Button variant="danger" size="sm" onClick={handleConfirmDeleteAllBackups}>
              <Trash2 className="size-4" aria-hidden="true" />
              {t('builder.backups.deleteAllConfirm')}
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted">
          {t('builder.backups.count', { count: backups.length })}
        </p>
      </Modal>
    </div>
  )
}
