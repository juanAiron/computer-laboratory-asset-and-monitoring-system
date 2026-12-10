import { useEffect, useId } from 'react'
import { X } from 'lucide-react'

export function ConfirmationModal({
  title,
  itemName,
  description,
  note,
  confirmLabel,
  confirmIcon: ConfirmIcon,
  tone = 'danger',
  onConfirm,
  onCancel,
  popupPresence = false,
}) {
  const titleId = useId()
  const isDanger = tone === 'danger'

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onCancel()
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onCancel])

  return (
    <div
      data-popup-presence={popupPresence ? 'exiting' : undefined}
      aria-hidden={popupPresence || undefined}
      className="fixed inset-0 z-[110] flex items-center justify-center bg-evergreen/50 p-4 md:left-[var(--app-sidebar-width)]"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onCancel()
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-5 shadow-2xl"
      >
        <div className="flex items-start gap-3">
          <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${isDanger ? 'bg-red-50 text-red-700' : 'bg-lime-cream text-hunter-green'}`}>
            <ConfirmIcon className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="text-lg font-bold text-evergreen">{title}</h2>
            <p className="mt-1 break-words text-sm text-hunter-green">{itemName}</p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close confirmation"
            className="rounded-lg p-2 text-hunter-green hover:bg-gray-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        {description && <p className="mt-4 text-sm text-evergreen">{description}</p>}
        {note && (
          <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            {note}
          </p>
        )}
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-palm-leaf/40 px-4 py-2 text-sm font-semibold text-evergreen hover:bg-gray-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold text-white ${isDanger ? 'bg-red-700 hover:bg-red-800' : 'bg-hunter-green hover:bg-evergreen'}`}
          >
            <ConfirmIcon className="h-4 w-4" aria-hidden="true" />
            {confirmLabel}
          </button>
        </div>
      </section>
    </div>
  )
}
