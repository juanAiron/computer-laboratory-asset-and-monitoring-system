import { useCallback, useEffect, useState } from 'react'
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react'
import { subscribeToToasts } from './toast'

const TOAST_STYLES = {
  success: {
    className: 'border-emerald-700 bg-emerald-700 text-white',
    Icon: CheckCircle2,
    role: 'status',
  },
  error: {
    className: 'border-red-700 bg-red-700 text-white',
    Icon: AlertCircle,
    role: 'alert',
  },
  warning: {
    className: 'border-amber-400 bg-amber-50 text-amber-950',
    Icon: AlertTriangle,
    role: 'status',
  },
  info: {
    className: 'border-sky-400 bg-sky-50 text-sky-950',
    Icon: Info,
    role: 'status',
  },
}

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])

  const dismissToast = useCallback((id) => {
    setToasts((current) => current.filter((item) => item.id !== id))
  }, [])

  useEffect(() => subscribeToToasts((nextToast) => {
    setToasts((current) => [...current, nextToast])
  }), [])

  useEffect(() => {
    const timeouts = toasts.map((item) => window.setTimeout(
      () => dismissToast(item.id),
      5000,
    ))
    return () => timeouts.forEach((timeout) => window.clearTimeout(timeout))
  }, [dismissToast, toasts])

  return (
    <>
      {children}
      <div
        className="pointer-events-none fixed left-1/2 top-16 z-[120] flex w-[min(22rem,calc(100%-2rem))] -translate-x-1/2 flex-col gap-2"
        aria-live="polite"
        aria-label="Action notifications"
      >
        {toasts.map((item) => {
          const { className, Icon, role } = TOAST_STYLES[item.type] || TOAST_STYLES.info
          return (
            <div
              key={item.id}
              role={role}
              className={`pointer-events-auto flex items-start gap-3 rounded-lg border-l-4 px-4 py-3 shadow-lg ${className}`}
            >
              <Icon className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold">{item.title}</p>
                <p className="mt-0.5 text-xs opacity-90">{item.message}</p>
              </div>
              <button
                type="button"
                onClick={() => dismissToast(item.id)}
                className="rounded p-0.5 opacity-70 hover:opacity-100"
                aria-label="Dismiss notification"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          )
        })}
      </div>
    </>
  )
}
