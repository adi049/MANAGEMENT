import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react'
import { cn } from '../lib/utils'

type ToastType = 'success' | 'error' | 'info'

interface Toast {
  id: number
  type: ToastType
  message: string
}

interface ToastContextValue {
  notify: (type: ToastType, message: string) => void
}

const ToastContext = createContext<ToastContextValue | null>(null)

const TOAST_DURATION_MS = 4200
let nextId = 0

const STYLES: Record<ToastType, { icon: typeof Info; iconClass: string; borderClass: string }> = {
  success: {
    icon: CheckCircle2,
    iconClass: 'text-brand-400',
    borderClass: 'border-l-brand-500',
  },
  error: {
    icon: AlertTriangle,
    iconClass: 'text-rose-400',
    borderClass: 'border-l-rose-600',
  },
  info: { icon: Info, iconClass: 'text-gold-300', borderClass: 'border-l-gold-400' },
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])

  const dismiss = useCallback((id: number) => {
    setToasts((current) => current.filter((t) => t.id !== id))
  }, [])

  const notify = useCallback(
    (type: ToastType, message: string) => {
      const id = ++nextId
      setToasts((current) => [...current.slice(-3), { id, type, message }])
      window.setTimeout(() => dismiss(id), TOAST_DURATION_MS)
    },
    [dismiss],
  )

  const value = useMemo(() => ({ notify }), [notify])

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-4 bottom-20 z-[80] flex flex-col gap-2 sm:left-auto sm:bottom-6 sm:right-6 sm:w-[360px]"
      >
        {toasts.map((toast) => {
          const style = STYLES[toast.type]
          const Icon = style.icon
          return (
            <div
              key={toast.id}
              role={toast.type === 'error' ? 'alert' : 'status'}
              className={cn(
                'pointer-events-auto flex items-start gap-3 rounded-lg border border-white/[0.07] border-l-2 bg-ink-800/95 px-4 py-3 shadow-pop backdrop-blur animate-toast-in',
                style.borderClass,
              )}
            >
              <Icon className={cn('mt-0.5 h-4 w-4 shrink-0', style.iconClass)} aria-hidden />
              <p className="flex-1 text-sm leading-snug text-zinc-200">{toast.message}</p>
              <button
                type="button"
                onClick={() => dismiss(toast.id)}
                aria-label="Dismiss notification"
                className="rounded p-0.5 text-zinc-500 transition-colors hover:text-zinc-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
              >
                <X className="h-3.5 w-3.5" aria-hidden />
              </button>
            </div>
          )
        })}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast() {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast must be used within <ToastProvider>')
  return useMemo(
    () => ({
      success: (message: string) => ctx.notify('success', message),
      error: (message: string) => ctx.notify('error', message),
      info: (message: string) => ctx.notify('info', message),
    }),
    [ctx],
  )
}
