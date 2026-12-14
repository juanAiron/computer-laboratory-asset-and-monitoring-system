import { useCallback, useEffect, useState } from 'react'
import {
  Activity,
  Bell,
  Boxes,
  CalendarDays,
  ChevronRight,
  CircleAlert,
  Laptop,
  UsersRound,
  X,
} from 'lucide-react'
import api from '../../api/client'
import { toast } from '../ui/toast'
import { hasAdminAccess, ROLE_LABELS } from '../../utils/roles'
import { UserInactivityReviewPanel } from '../../features/users/UserInactivityReviewPanel'

const CATEGORY_LABELS = {
  accounts: 'Accounts',
  reservations: 'Reservations',
  equipment: 'Equipment',
  assets: 'Assets',
  schedules: 'Schedules',
  other_activity: 'System',
}

const CATEGORY_ICONS = {
  accounts: UsersRound,
  reservations: CalendarDays,
  equipment: Laptop,
  assets: Boxes,
  schedules: CalendarDays,
  other_activity: Activity,
}

const ACTION_TITLES = {
  ASSET_CHECKED_OUT: 'Equipment checked out',
  ASSET_RETURNED: 'Equipment returned',
  ASSET_EDIT_REQUESTED: 'Asset change requested',
  ASSET_EDIT_REQUEST_APPROVED: 'Asset change approved',
  ASSET_EDIT_REQUEST_REJECTED: 'Asset change declined',
  BORROW_REQUESTED: 'Equipment approval requested',
  BORROW_REQUEST_APPROVED: 'Equipment request approved',
  BORROW_REQUEST_DENIED: 'Equipment request declined',
  BORROW_REQUEST_CANCELLED: 'Equipment request cancelled',
  CLASS_SCHEDULE_CREATED: 'Class schedule added',
  CLASS_SCHEDULE_UPDATED: 'Class schedule updated',
  CLASS_SCHEDULE_DELETED: 'Class schedule removed',
  LAB_RESERVATION_REQUESTED: 'Lab reservation requested',
  LAB_RESERVATION_APPROVED: 'Lab reservation approved',
  LAB_RESERVATION_DENIED: 'Lab reservation declined',
  LAB_RESERVATION_CANCELLED: 'Lab reservation cancelled',
  SOFTWARE_EDIT_REQUESTED: 'Software change requested',
  SOFTWARE_EDIT_REQUEST_APPROVED: 'Software change approved',
  SOFTWARE_EDIT_REQUEST_REJECTED: 'Software change declined',
  USER_AUTO_DEACTIVATED: 'Account deactivated',
  USER_CREATED: 'User account created',
  USER_UPDATED: 'User account updated',
}

function formatDate(value) {
  if (!value) return 'Date unavailable'
  return new Date(value).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  })
}

function formatTime(value) {
  if (!value) return ''
  return new Date(value).toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  })
}

function formatAction(action) {
  return action
    .replaceAll('_', ' ')
    .toLowerCase()
    .replace(/^\w/, (letter) => letter.toUpperCase())
}

function getActivityTitle(item) {
  return ACTION_TITLES[item.action] || formatAction(item.action)
}

function getActorDescription(item) {
  const role = item.actor_role ? ROLE_LABELS[item.actor_role] || item.actor_role : null
  return [item.actor_name || 'System', role].filter(Boolean).join(' · ')
}

export function NotificationCenter({ user }) {
  const [overview, setOverview] = useState({
    inactive_account_count: 0,
    unread_activity_count: 0,
    categories: [],
  })
  const [overviewError, setOverviewError] = useState('')
  const [overviewLoading, setOverviewLoading] = useState(true)
  const [activityItems, setActivityItems] = useState([])
  const [activityError, setActivityError] = useState('')
  const [activityLoading, setActivityLoading] = useState(false)
  const [inactiveReviews, setInactiveReviews] = useState([])
  const [reviewError, setReviewError] = useState('')
  const [reviewLoading, setReviewLoading] = useState(false)
  const [popupOpen, setPopupOpen] = useState(false)
  const [popupClosing, setPopupClosing] = useState(false)
  const [detail, setDetail] = useState(null)
  const [detailClosing, setDetailClosing] = useState(false)
  const [detailError, setDetailError] = useState('')

  const loadOverview = useCallback(async () => {
    try {
      const { data } = await api.get('/notifications/overview')
      setOverview(data)
      setOverviewError('')
    } catch (error) {
      setOverviewError(error.response?.data?.detail || 'Unable to load notifications.')
    } finally {
      setOverviewLoading(false)
    }
  }, [])

  const loadActivity = useCallback(async () => {
    setActivityLoading(true)
    try {
      const categories = Object.keys(CATEGORY_LABELS)
      const responses = await Promise.all(
        categories.map((category) => api.get(`/notifications/activity/${category}`)),
      )
      const items = responses
        .flatMap(({ data }) => data)
        .sort((left, right) => (
          new Date(right.created_at).getTime() - new Date(left.created_at).getTime()
          || right.id - left.id
        ))
      setActivityItems(items)
      setActivityError('')
    } catch (error) {
      setActivityError(error.response?.data?.detail || 'Unable to load activity notifications.')
    } finally {
      setActivityLoading(false)
    }
  }, [])

  useEffect(() => {
    loadOverview()
    const refreshInterval = window.setInterval(loadOverview, 60 * 1000)
    window.addEventListener('focus', loadOverview)
    window.addEventListener('user-inactivity-reviews-updated', loadOverview)
    return () => {
      window.clearInterval(refreshInterval)
      window.removeEventListener('focus', loadOverview)
      window.removeEventListener('user-inactivity-reviews-updated', loadOverview)
    }
  }, [loadOverview, user?.id])

  useEffect(() => {
    if (!popupOpen) return undefined

    loadActivity()
    const refreshInterval = window.setInterval(loadActivity, 60 * 1000)
    return () => window.clearInterval(refreshInterval)
  }, [loadActivity, popupOpen])

  const closeDetail = useCallback(() => {
    const prefersReducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches
    if (prefersReducedMotion) {
      setDetail(null)
      setDetailClosing(false)
      return
    }
    setDetailClosing(true)
  }, [])

  const closePopup = useCallback(() => {
    if (detail) {
      closeDetail()
      return
    }
    const prefersReducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches
    if (prefersReducedMotion) {
      setPopupOpen(false)
      setPopupClosing(false)
      return
    }
    setPopupClosing(true)
  }, [closeDetail, detail])

  const openInactiveReviews = useCallback(async () => {
    setDetail({ type: 'inactive' })
    setDetailClosing(false)
    setReviewError('')
    setReviewLoading(true)
    try {
      const { data } = await api.get('/users/inactivity-reviews')
      setInactiveReviews(data.filter((review) => review.status === 'pending'))
    } catch (error) {
      setReviewError(error.response?.data?.detail || 'Unable to load accounts for review.')
    } finally {
      setReviewLoading(false)
    }
  }, [])

  const resolveInactiveReview = useCallback(async (review, decision) => {
    setReviewError('')
    try {
      await api.post(`/users/inactivity-reviews/${review.id}/resolve`, { decision })
      toast.success('Inactive account review completed.')
      window.dispatchEvent(new Event('user-inactivity-reviews-updated'))
    } catch (error) {
      const message = error.response?.data?.detail || 'Unable to update this inactivity review.'
      setReviewError(message)
      toast.error(message)
      return false
    }

    await Promise.all([loadOverview(), loadActivity()])
    setReviewLoading(true)
    try {
      const { data } = await api.get('/users/inactivity-reviews')
      setInactiveReviews(data.filter((item) => item.status === 'pending'))
    } catch (error) {
      setReviewError(error.response?.data?.detail || 'Unable to refresh accounts for review.')
    } finally {
      setReviewLoading(false)
    }
    return true
  }, [loadActivity, loadOverview])

  const openActivityDetail = useCallback(async (item) => {
    setDetail({ type: 'activity', item })
    setDetailClosing(false)
    setDetailError('')
    try {
      await api.post(`/notifications/activity/${item.category}/${item.id}/read`)
      setActivityItems((current) => current.map((activity) => (
        activity.id === item.id ? { ...activity, is_read: true } : activity
      )))
      await loadOverview()
    } catch (error) {
      const message = error.response?.data?.detail || 'Unable to mark this activity as read.'
      setDetailError(message)
      toast.error(message)
    }
  }, [loadOverview])

  useEffect(() => {
    if (!popupOpen) return undefined

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        if (document.querySelector('[data-inactivity-review-modal]')) return
        closePopup()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [closePopup, popupOpen])

  const unreadTotal = overview.inactive_account_count + overview.unread_activity_count

  return (
    <>
      <button
        type="button"
        aria-label={`Open notifications. ${unreadTotal} unread`}
        title="Notifications"
        aria-haspopup="dialog"
        aria-expanded={popupOpen}
        onClick={() => {
          setPopupClosing(false)
          setPopupOpen(true)
          loadOverview()
        }}
        className="relative rounded-lg p-2 text-cornsilk transition-colors hover:bg-white/10"
      >
        <Bell className="h-5 w-5" aria-hidden="true" />
        {unreadTotal > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">
            {unreadTotal > 99 ? '99+' : unreadTotal}
          </span>
        )}
      </button>

      {popupOpen && (
        <div
          className={`${popupClosing ? 'modal-backdrop-exit' : 'modal-backdrop-enter'} fixed inset-0 z-[120] flex items-center justify-center bg-evergreen/50 p-4 md:left-[var(--app-sidebar-width)]`}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closePopup()
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="notification-center-title"
            className={`${popupClosing ? 'modal-dialog-exit' : 'modal-dialog-enter'} flex max-h-[85vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-palm-leaf/30 bg-white shadow-2xl`}
            onAnimationEnd={(event) => {
              if (event.target === event.currentTarget && popupClosing) {
                setPopupOpen(false)
                setPopupClosing(false)
                setDetail(null)
              }
            }}
          >
            <header className="flex items-start justify-between gap-4 border-b border-palm-leaf/20 p-5">
              <div>
                <h2 id="notification-center-title" className="text-lg font-bold text-evergreen">
                  Notifications
                </h2>
                <p className="mt-1 text-sm text-hunter-green">
                  Updates and actions that need your attention.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close notifications"
                onClick={closePopup}
                className="shrink-0 rounded-lg p-2 text-hunter-green hover:bg-cornsilk/60"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </header>

            <div className="min-h-0 flex-1 overflow-y-auto p-5">
              {overviewError && (
                <div className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
                  <p role="alert">{overviewError}</p>
                  <button type="button" onClick={loadOverview} className="mt-2 font-semibold underline">
                    Retry
                  </button>
                </div>
              )}
              {activityError && (
                <div className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
                  <p role="alert">{activityError}</p>
                  <button type="button" onClick={loadActivity} className="mt-2 font-semibold underline">
                    Retry
                  </button>
                </div>
              )}

              {overviewLoading && activityLoading && !activityItems.length ? (
                <p className="text-sm text-hunter-green">Loading notifications…</p>
              ) : (
                <ul className="divide-y divide-palm-leaf/25 border-y border-palm-leaf/25">
                  {hasAdminAccess(user) && overview.inactive_account_count > 0 && (
                    <li>
                      <button
                        type="button"
                        onClick={openInactiveReviews}
                        className="flex w-full items-center gap-3 px-3 py-4 text-left transition-colors hover:bg-cornsilk/30"
                      >
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-800">
                          <CircleAlert className="h-5 w-5" aria-hidden="true" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block font-semibold text-evergreen">Review User Account</span>
                          <span className="mt-1 block text-sm text-hunter-green">
                            {overview.inactive_account_count} account{overview.inactive_account_count === 1 ? '' : 's'} need review
                          </span>
                        </span>
                        <span className="shrink-0 rounded-full bg-cornsilk px-2.5 py-1 text-sm font-bold text-evergreen">
                          {overview.inactive_account_count}
                        </span>
                        <ChevronRight className="h-4 w-4 shrink-0 text-hunter-green" aria-hidden="true" />
                      </button>
                    </li>
                  )}

                  {activityItems.map((item) => {
                    const Icon = CATEGORY_ICONS[item.category] || Activity
                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => openActivityDetail(item)}
                          className="flex w-full items-center gap-3 px-3 py-4 text-left transition-colors hover:bg-cornsilk/30"
                        >
                          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-hunter-green/10 text-hunter-green">
                            <Icon className="h-5 w-5" aria-hidden="true" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-semibold text-evergreen">
                              {getActivityTitle(item)}
                            </span>
                            <span className="mt-1 block truncate text-sm text-hunter-green">
                              {getActorDescription(item)}
                            </span>
                            {item.details && (
                              <span className="mt-1 block truncate text-xs text-hunter-green/80">
                                {item.details}
                              </span>
                            )}
                          </span>
                          <span className="shrink-0 rounded-full bg-cornsilk/70 px-2.5 py-1 text-xs font-semibold text-hunter-green">
                            {CATEGORY_LABELS[item.category] || item.category}
                          </span>
                          {!item.is_read && (
                            <span
                              className="h-2 w-2 shrink-0 rounded-full bg-fern"
                              aria-label="Unread notification"
                            />
                          )}
                          <time
                            className="hidden shrink-0 text-xs text-hunter-green md:block"
                            dateTime={item.created_at}
                          >
                            {formatDate(item.created_at)}
                          </time>
                          <ChevronRight className="h-4 w-4 shrink-0 text-hunter-green" aria-hidden="true" />
                        </button>
                      </li>
                    )
                  })}
                  {!activityLoading && !activityItems.length && overview.inactive_account_count === 0 && (
                    <li className="px-3 py-8 text-center text-sm text-hunter-green">
                      No notifications yet.
                    </li>
                  )}
                </ul>
              )}
              <p className="mt-4 text-xs text-hunter-green">
                Categories are shown with each activity. Administrators see all recorded activity.
              </p>
            </div>
            <footer className="flex justify-end border-t border-palm-leaf/20 p-4">
              <button
                type="button"
                onClick={closePopup}
                className="rounded-lg border border-palm-leaf/40 px-4 py-2 text-sm font-semibold text-evergreen hover:bg-cornsilk/50"
              >
                Close
              </button>
            </footer>
          </section>
        </div>
      )}

      {popupOpen && detail && (
        <div
          className={`${detailClosing ? 'modal-backdrop-exit' : 'modal-backdrop-enter'} fixed inset-0 z-[130] flex items-center justify-center bg-evergreen/55 p-4 md:left-[var(--app-sidebar-width)]`}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeDetail()
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="notification-detail-title"
            className={`${detailClosing ? 'modal-dialog-exit' : 'modal-dialog-enter'} flex max-h-[88vh] w-full ${
              detail.type === 'inactive' ? 'max-w-5xl' : 'max-w-xl'
            } flex-col overflow-hidden rounded-2xl border border-palm-leaf/30 bg-white shadow-2xl`}
            onAnimationEnd={(event) => {
              if (event.target === event.currentTarget && detailClosing) {
                setDetail(null)
                setDetailClosing(false)
              }
            }}
          >
            <header className="flex items-start justify-between gap-4 border-b border-palm-leaf/20 p-5">
              <div>
                <button
                  type="button"
                  onClick={closeDetail}
                  className="mb-2 text-xs font-semibold text-hunter-green hover:text-evergreen"
                >
                  Back to notifications
                </button>
                <h2 id="notification-detail-title" className="text-lg font-bold text-evergreen">
                  {detail.type === 'inactive'
                    ? 'Review User Account'
                    : getActivityTitle(detail.item)}
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close notification details"
                onClick={closeDetail}
                className="shrink-0 rounded-lg p-2 text-hunter-green hover:bg-cornsilk/60"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </header>

            <div className="min-h-0 flex-1 overflow-y-auto p-5">
              {detail.type === 'activity' && detailError && (
                <div className="mb-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
                  <p role="alert">{detailError}</p>
                </div>
              )}

              {detail.type === 'inactive' ? (
                <UserInactivityReviewPanel
                  reviews={inactiveReviews}
                  loading={reviewLoading}
                  error={reviewError}
                  onResolve={resolveInactiveReview}
                  overlayZIndex={150}
                />
              ) : (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-cornsilk/70 px-2.5 py-1 text-xs font-semibold text-hunter-green">
                      {CATEGORY_LABELS[detail.item.category] || detail.item.category}
                    </span>
                    <time className="text-xs text-hunter-green" dateTime={detail.item.created_at}>
                      {formatDate(detail.item.created_at)}
                      {formatTime(detail.item.created_at) && ` · ${formatTime(detail.item.created_at)}`}
                    </time>
                  </div>
                  <p className="text-sm text-hunter-green">
                    {getActorDescription(detail.item)}
                  </p>
                  {detail.item.details ? (
                    <p className="whitespace-pre-wrap break-words rounded-lg bg-cornsilk/35 p-4 text-sm text-evergreen">
                      {detail.item.details}
                    </p>
                  ) : (
                    <p className="text-sm text-evergreen">
                      {detail.item.entity_type}
                      {detail.item.entity_id ? ` #${detail.item.entity_id}` : ''}
                    </p>
                  )}
                </div>
              )}
            </div>
          </section>
        </div>
      )}
    </>
  )
}
