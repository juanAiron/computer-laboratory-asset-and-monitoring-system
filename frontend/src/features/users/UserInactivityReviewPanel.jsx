import { useCallback, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { History, RotateCcw, Trash2, X } from 'lucide-react'
import api from '../../api/client'

function formatDate(value) {
  if (!value) return 'Never logged in'
  return new Date(value).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  })
}

function formatAction(value) {
  return value.replaceAll('_', ' ').toLowerCase()
}

export function UserInactivityReviewPanel({
  reviews,
  loading,
  error,
  onResolve,
  overlayZIndex = 110,
}) {
  const [activityByReview, setActivityByReview] = useState({})
  const [loadingReviewId, setLoadingReviewId] = useState(null)
  const [activityError, setActivityError] = useState('')
  const [selectedReview, setSelectedReview] = useState(null)
  const [reviewConfirmation, setReviewConfirmation] = useState(null)
  const [resolvingReviewId, setResolvingReviewId] = useState(null)
  const [closingModal, setClosingModal] = useState(null)

  const startModalClose = useCallback((modal) => {
    const prefersReducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches
    if (prefersReducedMotion) {
      if (modal === 'activity') setSelectedReview(null)
      else setReviewConfirmation(null)
      setClosingModal(null)
      return
    }

    setClosingModal(modal)
  }, [])

  useEffect(() => {
    if (!selectedReview && !reviewConfirmation) return undefined

    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && resolvingReviewId === null) {
        if (reviewConfirmation) {
          startModalClose('confirmation')
        } else if (selectedReview) {
          startModalClose('activity')
        }
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [resolvingReviewId, reviewConfirmation, selectedReview, startModalClose])

  const confirmResolution = async () => {
    if (!reviewConfirmation) return
    const { review, decision } = reviewConfirmation
    setResolvingReviewId(review.id)
    try {
      const resolved = await onResolve(review, decision)
      if (resolved) startModalClose('confirmation')
    } finally {
      setResolvingReviewId(null)
    }
  }

  const loadActivity = async (reviewId) => {
    setLoadingReviewId(reviewId)
    setActivityError('')
    try {
      const { data } = await api.get(`/users/inactivity-reviews/${reviewId}/activity`)
      setActivityByReview((current) => ({ ...current, [reviewId]: data }))
    } catch (loadError) {
      setActivityError(
        loadError.response?.data?.detail || 'Unable to load this account’s action log.',
      )
    } finally {
      setLoadingReviewId(null)
    }
  }

  const pendingCount = reviews.filter((review) => review.status === 'pending').length
  const isDeleteConfirmation = reviewConfirmation?.decision === 'anonymize'
  const openActivity = (review) => {
    setClosingModal(null)
    setSelectedReview(review)
    setActivityError('')
    if (!activityByReview[review.id]) loadActivity(review.id)
  }

  return (
    <section className="rounded-xl border border-palm-leaf/30 bg-white p-4 shadow-sm md:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-semibold text-evergreen">Inactive account reviews</h2>
          <p className="mt-1 text-sm text-hunter-green">
            Accounts inactive for four years are marked to be deleted and listed here for review.
          </p>
        </div>
        <span className="rounded-full bg-lime-cream px-3 py-1 text-sm font-semibold text-evergreen">
          {pendingCount} pending
        </span>
      </div>

      {error && <p role="alert" className="mb-3 text-sm text-red-700">{error}</p>}
      {loading ? (
        <p className="text-sm text-hunter-green">Loading inactivity reviews…</p>
      ) : reviews.length === 0 ? (
        <p className="rounded-lg bg-cornsilk/40 p-3 text-sm text-hunter-green">
          No inactive accounts need review.
        </p>
      ) : (
        <div className="space-y-3">
          {reviews.map((review) => (
            <article
              key={review.id}
              className="rounded-lg border border-palm-leaf/25 p-3 md:p-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="font-semibold text-evergreen">
                    {review.account_name_snapshot}
                  </h3>
                  <p className="break-all text-sm text-hunter-green">
                    {review.account_email_snapshot}
                  </p>
                  <p className="mt-1 text-xs text-hunter-green">
                    Last login: {formatDate(review.last_login_at)}
                    {!review.last_login_at && ` · Account created: ${formatDate(review.inactive_since)}`}
                    {' · Flagged: '}{formatDate(review.detected_at)}
                  </p>
                </div>
                <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                  review.status === 'pending'
                    ? 'bg-amber-100 text-amber-900'
                    : review.status === 'anonymized'
                      ? 'bg-gray-100 text-gray-700'
                      : 'bg-emerald-100 text-emerald-900'
                }`}>
                  {review.status === 'pending'
                    ? 'Needs review'
                    : review.status === 'anonymized'
                        ? 'Deleted'
                      : 'Reactivated'}
                </span>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-palm-leaf/15 pt-3">
                <button
                  type="button"
                  onClick={() => openActivity(review)}
                  className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-palm-leaf/40 px-3 text-xs font-semibold text-hunter-green transition-colors hover:bg-cornsilk/50"
                >
                  <History className="h-3.5 w-3.5" aria-hidden="true" />
                  View account logs
                </button>
                {review.status === 'pending' && (
                  <div className="ml-auto flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setReviewConfirmation({ review, decision: 'reactivate' })}
                      className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-palm-leaf/50 px-3 text-xs font-semibold text-hunter-green hover:bg-cornsilk/50"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      Reactivate
                    </button>
                    <button
                      type="button"
                      onClick={() => setReviewConfirmation({ review, decision: 'anonymize' })}
                      className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-red-300 px-3 text-xs font-semibold text-red-800 hover:bg-red-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Delete
                    </button>
                  </div>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      {selectedReview && createPortal(
        <div
          data-inactivity-review-modal
          style={{ zIndex: overlayZIndex }}
          className={`${closingModal === 'activity' ? 'modal-backdrop-exit' : 'modal-backdrop-enter'} fixed inset-0 z-[110] flex items-center justify-center bg-evergreen/50 p-4`}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) startModalClose('activity')
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="account-activity-title"
            className={`${closingModal === 'activity' ? 'modal-dialog-exit' : 'modal-dialog-enter'} flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-palm-leaf/30 bg-white shadow-2xl`}
            onAnimationEnd={(event) => {
              if (event.target === event.currentTarget && closingModal === 'activity') {
                setSelectedReview(null)
                setClosingModal(null)
              }
            }}
          >
            <header className="flex items-start justify-between gap-4 border-b border-palm-leaf/20 p-5">
              <div className="min-w-0">
                <h2 id="account-activity-title" className="text-lg font-bold text-evergreen">
                  Account action log
                </h2>
                <p className="mt-1 truncate text-sm text-hunter-green">
                  {selectedReview.account_name_snapshot} · {selectedReview.account_email_snapshot}
                </p>
              </div>
              <button
                type="button"
                onClick={() => startModalClose('activity')}
                aria-label="Close account action log"
                className="shrink-0 rounded-lg p-2 text-hunter-green hover:bg-cornsilk/60"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </header>
            <div className="min-h-0 flex-1 overflow-y-auto p-5">
              {activityError && (
                <p role="alert" className="mb-3 text-sm text-red-700">{activityError}</p>
              )}
              {loadingReviewId === selectedReview.id ? (
                <p className="text-sm text-hunter-green">Loading action log…</p>
              ) : activityByReview[selectedReview.id] ? (
                activityByReview[selectedReview.id].length ? (
                  <ol className="list-none divide-y divide-palm-leaf/25 overflow-hidden rounded-lg border border-palm-leaf/25">
                    {activityByReview[selectedReview.id].map((entry) => (
                      <li key={entry.id} className="px-3 py-3 text-sm first:pt-3">
                        <p className="font-medium capitalize text-evergreen">
                          {formatAction(entry.action)}
                          {entry.entity_type && ` · ${entry.entity_type}`}
                          {entry.entity_id != null && ` #${entry.entity_id}`}
                        </p>
                        {entry.details && <p className="mt-0.5 text-hunter-green">{entry.details}</p>}
                        <time className="mt-0.5 block text-xs text-hunter-green">
                          {formatDate(entry.created_at)}
                        </time>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="text-sm text-hunter-green">No recorded actions for this account.</p>
                )
              ) : activityError ? (
                <button
                  type="button"
                  onClick={() => loadActivity(selectedReview.id)}
                  className="text-sm font-semibold text-hunter-green underline"
                >
                  Retry
                </button>
              ) : null}
            </div>
          </section>
        </div>,
        document.body,
      )}

      {reviewConfirmation && createPortal(
        <div
          data-inactivity-review-modal
          style={{ zIndex: overlayZIndex + 10 }}
          className={`${closingModal === 'confirmation' ? 'modal-backdrop-exit' : 'modal-backdrop-enter'} fixed inset-0 z-[120] flex items-center justify-center bg-evergreen/50 p-4`}
          onMouseDown={(event) => {
            if (
              event.target === event.currentTarget
              && resolvingReviewId === null
            ) {
              startModalClose('confirmation')
            }
          }}
        >
          <section
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="inactive-user-confirmation-title"
            aria-describedby="inactive-user-confirmation-description"
            className={`${closingModal === 'confirmation' ? 'modal-dialog-exit' : 'modal-dialog-enter'} w-full max-w-md rounded-2xl border bg-white p-5 shadow-2xl ${
              isDeleteConfirmation ? 'border-red-200' : 'border-palm-leaf/30'
            }`}
            onAnimationEnd={(event) => {
              if (event.target === event.currentTarget && closingModal === 'confirmation') {
                setReviewConfirmation(null)
                setClosingModal(null)
              }
            }}
          >
            <div className="flex items-start gap-3">
              <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
                isDeleteConfirmation ? 'bg-red-50 text-red-700' : 'bg-cornsilk text-hunter-green'
              }`}>
                {isDeleteConfirmation
                  ? <Trash2 className="h-5 w-5" aria-hidden="true" />
                  : <RotateCcw className="h-5 w-5" aria-hidden="true" />}
              </span>
              <div className="min-w-0 flex-1">
                <h2 id="inactive-user-confirmation-title" className="text-lg font-bold text-evergreen">
                  {isDeleteConfirmation ? 'Delete this account?' : 'Reactivate this account?'}
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close confirmation"
                disabled={resolvingReviewId !== null}
                onClick={() => startModalClose('confirmation')}
                className="rounded-lg p-2 text-hunter-green hover:bg-cornsilk/60 disabled:opacity-50"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <p id="inactive-user-confirmation-description" className="mt-4 text-sm text-evergreen">
              {isDeleteConfirmation
                ? 'Removes access and anonymizes personal details. Records and logs stay. Cannot be undone.'
                : 'Restores system access. Account history stays unchanged.'}
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={resolvingReviewId !== null}
                onClick={() => startModalClose('confirmation')}
                className="rounded-lg border border-palm-leaf/40 px-4 py-2 text-sm font-semibold text-evergreen hover:bg-gray-50 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={resolvingReviewId !== null}
                onClick={confirmResolution}
                className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50 ${
                  isDeleteConfirmation
                    ? 'bg-red-700 hover:bg-red-800'
                    : 'bg-hunter-green hover:bg-evergreen'
                }`}
              >
                {isDeleteConfirmation
                  ? <Trash2 className="h-4 w-4" aria-hidden="true" />
                  : <RotateCcw className="h-4 w-4" aria-hidden="true" />}
                {resolvingReviewId === reviewConfirmation.review.id
                  ? (isDeleteConfirmation ? 'Deleting…' : 'Reactivating…')
                  : (isDeleteConfirmation ? 'Delete' : 'Reactivate')}
              </button>
            </div>
          </section>
        </div>,
        document.body,
      )}
    </section>
  )
}
