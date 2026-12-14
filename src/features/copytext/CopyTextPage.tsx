import { AlertTriangle, CheckCircle2, Copy, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Textarea } from '@/components/ui/Textarea'
import { useToast } from '@/components/ui/Toast'
import { useI18n } from '@/hooks/useI18n'
import { useSEO } from '@/hooks/useSEO'
import { copyText } from '@/lib/clipboard'
import { formatNumber } from '@/lib/i18n'
import { countCharacters, countWords } from '@/lib/text'
import { cn } from '@/lib/utils'

type CopyStatus = 'idle' | 'copied' | 'failed'

const STATUS_RESET_MS = 4000

/**
 * Dedicated copy utility: paste or type text, copy the full content with one
 * tap (or Ctrl/⌘ + Enter), and get a visible confirmation. Everything stays on
 * the device.
 */
export function CopyTextPage() {
  const { t, locale } = useI18n()
  const showToast = useToast()
  const [text, setText] = useState('')
  const [status, setStatus] = useState<CopyStatus>('idle')
  const [isCopying, setIsCopying] = useState(false)
  const resetTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const copyingRef = useRef(false)

  useSEO({ title: `${t('copy.title')} — SkillForge OS`, description: t('copy.subtitle') })

  useEffect(
    () => () => {
      if (resetTimer.current) clearTimeout(resetTimer.current)
    },
    [],
  )

  const chars = countCharacters(text)
  const words = countWords(text)
  const canCopy = text.trim().length > 0

  function clearResetTimer() {
    if (resetTimer.current) {
      clearTimeout(resetTimer.current)
      resetTimer.current = null
    }
  }

  function resetStatus() {
    clearResetTimer()
    setStatus('idle')
  }

  function scheduleReset() {
    clearResetTimer()
    resetTimer.current = setTimeout(() => {
      resetTimer.current = null
      setStatus('idle')
    }, STATUS_RESET_MS)
  }

  async function handleCopy() {
    if (!canCopy || copyingRef.current) return

    copyingRef.current = true
    setIsCopying(true)

    try {
      const ok = await copyText(text)
      setStatus(ok ? 'copied' : 'failed')
      showToast({
        message: ok ? t('copy.copied') : t('copy.failed'),
        tone: ok ? 'success' : 'danger',
      })
      scheduleReset()
    } finally {
      copyingRef.current = false
      setIsCopying(false)
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault()
      void handleCopy()
    }
  }

  function handleClear() {
    setText('')
    resetStatus()
  }

  function handleChange(value: string) {
    setText(value)
    resetStatus()
  }

  return (
    <div className="page-shell max-w-4xl">
      <header className="page-header">
        <p className="page-eyebrow">
          {t('copy.eyebrow')}
        </p>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <h1 className="page-title">{t('copy.title')}</h1>
            <p className="page-lead">{t('copy.subtitle')}</p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge tone="primary" withDot>
              {t('common.demo')}
            </Badge>
            <Badge tone="neutral">{t('common.localOnly')}</Badge>
          </div>
        </div>
      </header>

      <Card className="flex flex-col gap-4">
        <Textarea
          label={t('copy.label')}
          hint={t('copy.hint')}
          value={text}
          onChange={(event) => handleChange(event.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={t('copy.placeholder')}
          rows={10}
          dir="auto"
          autoCapitalize="sentences"
          autoCorrect="on"
          spellCheck
          className="min-h-44 text-sm leading-relaxed"
        />

        <div className="flex flex-col gap-3 border-t border-border-subtle pt-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-muted">
            {t('copy.count', {
              chars: formatNumber(locale, chars),
              words: formatNumber(locale, words),
            })}
          </p>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <Button
              variant="secondary"
              onClick={handleClear}
              disabled={text.length === 0}
              className="w-full sm:w-auto"
            >
              <Trash2 className="size-4" aria-hidden="true" />
              {t('copy.clear')}
            </Button>
            <Button
              onClick={handleCopy}
              disabled={!canCopy}
              isLoading={isCopying}
              aria-keyshortcuts="Control+Enter Meta+Enter"
              className="w-full sm:w-auto"
            >
              <Copy className="size-4" aria-hidden="true" />
              {t('copy.action')}
              <kbd
                aria-hidden="true"
                dir="ltr"
                className="ms-1 hidden text-[11px] font-semibold opacity-70 sm:inline"
              >
                Ctrl/⌘ ↵
              </kbd>
            </Button>
          </div>
        </div>

        <p
          role="status"
          aria-live="polite"
          aria-atomic="true"
          className={cn(
            'flex min-h-6 items-center gap-2 text-sm font-medium',
            status === 'failed' ? 'text-danger' : 'text-success',
          )}
        >
          {status === 'copied' ? (
            <>
              <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
              {t('copy.copied')}
            </>
          ) : null}
          {status === 'failed' ? (
            <>
              <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
              {t('copy.failed')}
            </>
          ) : null}
        </p>
      </Card>

      <p className="text-[11px] leading-relaxed text-muted">{t('copy.localNote')}</p>
    </div>
  )
}
