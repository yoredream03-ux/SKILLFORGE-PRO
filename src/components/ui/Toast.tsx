import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { useI18n } from '@/hooks/useI18n'
import { cn } from '@/lib/utils'

export type ToastTone = 'info' | 'success' | 'danger'

export interface ToastOptions {
  readonly message: string
  readonly tone?: ToastTone
  readonly actionLabel?: string
  readonly onAction?: () => void
}

interface ToastItem extends ToastOptions {
  readonly id: number
}

type ShowToast = (options: ToastOptions) => void

const ToastContext = createContext<ShowToast | null>(null)

const toneIcon = {
  info: Info,
  success: CheckCircle2,
  danger: AlertTriangle,
} as const

const toneClass = {
  info: 'text-primary',
  success: 'text-success',
  danger: 'text-danger',
} as const

const TOAST_DURATION = 6000

export function ToastProvider({ children }: { children: ReactNode }) {
  const { t } = useI18n()
  const [toasts, setToasts] = useState<ToastItem[]>([])
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>())
  const nextId = useRef(1)

  const dismiss = useCallback((id: number) => {
    const timer = timers.current.get(id)
    if (timer) clearTimeout(timer)
    timers.current.delete(id)
    setToasts((current) => current.filter((toast) => toast.id !== id))
  }, [])

  const showToast = useCallback<ShowToast>(
    (options) => {
      const id = nextId.current++
      setToasts((current) => [...current.slice(-2), { ...options, id }])
      const timer = setTimeout(() => dismiss(id), TOAST_DURATION)
      timers.current.set(id, timer)
    },
    [dismiss],
  )

  useEffect(() => {
    const pending = timers.current
    return () => {
      for (const timer of pending.values()) clearTimeout(timer)
      pending.clear()
    }
  }, [])

  const value = useMemo(() => showToast, [showToast])

  return (
    <ToastContext value={value}>
      {children}
      <div
        aria-live="polite"
        aria-atomic="false"
        className="pointer-events-none fixed inset-x-4 bottom-4 z-[90] flex flex-col gap-2 sm:inset-x-auto sm:end-6 sm:bottom-6 sm:w-96"
      >
        {toasts.map((toast) => {
          const Icon = toneIcon[toast.tone ?? 'info']
          return (
            <div
              key={toast.id}
              role="status"
              className="glass-card pointer-events-auto flex animate-fade-up items-start gap-3 p-3.5 shadow-card-hover"
            >
              <Icon className={cn('mt-0.5 size-5 shrink-0', toneClass[toast.tone ?? 'info'])} aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-foreground">{toast.message}</p>
                {toast.actionLabel && toast.onAction ? (
                  <button
                    type="button"
                    onClick={() => {
                      toast.onAction?.()
                      dismiss(toast.id)
                    }}
                    className="mt-1.5 rounded-md text-sm font-bold text-primary underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  >
                    {toast.actionLabel}
                  </button>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => dismiss(toast.id)}
                aria-label={t('common.dismiss')}
                className="grid size-7 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-surface-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                <X className="size-3.5" aria-hidden="true" />
              </button>
            </div>
          )
        })}
      </div>
    </ToastContext>
  )
}

export function useToast(): ShowToast {
  const context = useContext(ToastContext)
  if (!context) throw new Error('useToast must be used inside <ToastProvider>')
  return context
}
