import { useCallback, useEffect, useState } from 'react'
import {
  CalendarDays,
  CheckCircle2,
  Clock3,
  Plus,
  XCircle,
  X,
} from 'lucide-react'
import api from '../../api/client'
import { PopupPresence } from '../../components/ui/PopupPresence'
import { formatLabRoomName } from '../assets/inventoryFormatters'
import { ClassSessionsPage } from '../sessions/ClassSessionsPage'
import { LabReservationForm } from '../labs/LabReservationForm'

const MAX_PENDING_STUDENT_RESERVATIONS = 2

function getErrorMessage(error, fallback) {
  return error.response?.data?.detail || fallback
}

function formatDateTime(value) {
  if (!value) return '—'
  return new Date(value).toLocaleString([], {
    dateStyle: 'medium',
    timeStyle: 'short',
  })
}

function statusStyle(status) {
  return (
    {
      pending: 'border-amber-200 bg-amber-50 text-amber-800',
      approved: 'border-emerald-200 bg-emerald-50 text-emerald-800',
      denied: 'border-red-200 bg-red-50 text-red-700',
      cancelled: 'border-gray-200 bg-gray-100 text-gray-600',
    }[status] || 'border-gray-200 bg-gray-100 text-gray-600'
  )
}

function ReservationCard({ reservation, onCancel }) {
  const canCancel =
    ['pending', 'approved'].includes(reservation.status) &&
    new Date(reservation.start_at).getTime() > Date.now()

  return (
    <article className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm transition-shadow hover:shadow-md">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-gray-100 bg-gradient-to-r from-lime-cream/50 to-white px-4 py-4">
        <div className="min-w-0">
          <h3 className="text-lg font-bold text-evergreen">
            {formatLabRoomName({
              code: reservation.lab_code,
              name: reservation.lab_name,
            })}
          </h3>
          <p className="mt-1 text-sm text-hunter-green">
            {reservation.course_name} <span aria-hidden="true">·</span>{' '}
            {reservation.activity_type}
          </p>
        </div>
        <span
          className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-semibold capitalize ${statusStyle(reservation.status)}`}
        >
          {reservation.status}
        </span>
      </header>
      <div className="space-y-4 p-4">
        <div className="grid gap-2 text-sm sm:grid-cols-2">
          <p className="flex items-center gap-2 rounded-lg bg-gray-50 px-3 py-2.5 text-hunter-green">
            <CalendarDays className="h-4 w-4 shrink-0 text-hunter-green" aria-hidden="true" />
            <span>
              <span className="block text-xs font-semibold text-evergreen">Starts</span>
              {formatDateTime(reservation.start_at)}
            </span>
          </p>
          <p className="flex items-center gap-2 rounded-lg bg-gray-50 px-3 py-2.5 text-hunter-green">
            <Clock3 className="h-4 w-4 shrink-0 text-hunter-green" aria-hidden="true" />
            <span>
              <span className="block text-xs font-semibold text-evergreen">Ends</span>
              {formatDateTime(reservation.end_at)}
            </span>
          </p>
          <p className="rounded-lg bg-gray-50 px-3 py-2.5 text-sm text-hunter-green">
            <span className="font-semibold text-evergreen">Attendees:</span>{' '}
            {reservation.attendee_count}
          </p>
          <p className="rounded-lg bg-gray-50 px-3 py-2.5 text-sm text-hunter-green">
            <span className="font-semibold text-evergreen">Department:</span>{' '}
            {reservation.department}
          </p>
          <p className="rounded-lg bg-gray-50 px-3 py-2.5 text-sm text-hunter-green sm:col-span-2">
            <span className="font-semibold text-evergreen">Endorser:</span>{' '}
            {reservation.endorser_name}
          </p>
          {reservation.status === 'approved' && reservation.reviewed_at && (
            <p className="rounded-lg bg-emerald-50 px-3 py-2.5 text-sm text-emerald-800 sm:col-span-2">
              <span className="font-semibold">Report date:</span>{' '}
              {formatDateTime(reservation.reviewed_at)}
            </p>
          )}
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-hunter-green">
            Purpose
          </p>
          <p className="mt-1 text-sm leading-6 text-evergreen">
            {reservation.purpose}
          </p>
        </div>
        <div className="space-y-1 text-sm text-hunter-green">
          <p>
            <span className="font-semibold text-evergreen">Equipment:</span>{' '}
            {reservation.equipment_brought || 'None'}
          </p>
          {reservation.remarks && (
            <p>
              <span className="font-semibold text-evergreen">Remarks:</span>{' '}
              {reservation.remarks}
            </p>
          )}
        </div>
        {reservation.participants?.length > 0 && (
          <div className="rounded-xl border border-palm-leaf/15 bg-cornsilk/40 px-3 py-3 text-xs text-hunter-green">
            <p className="font-semibold text-evergreen">Participants</p>
            <ul className="mt-2 grid gap-1.5 sm:grid-cols-2">
              {reservation.participants.map((participant) => (
                <li
                  key={`${participant.id_number}-${participant.name}`}
                  className="rounded-md bg-white/80 px-2 py-1.5"
                >
                  {participant.id_number} · {participant.name}
                </li>
              ))}
            </ul>
          </div>
        )}
        {reservation.review_note && (
          <p className="rounded-lg border-l-4 border-hunter-green bg-lime-cream/40 px-3 py-2 text-sm text-evergreen">
            <span className="font-semibold">Staff note:</span>{' '}
            {reservation.review_note}
          </p>
        )}
        {canCancel && (
          <div className="flex justify-end border-t border-gray-100 pt-3">
            <button
              type="button"
              onClick={() => onCancel(reservation)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-3 py-2 text-sm font-semibold text-red-700 transition hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-300"
            >
              <XCircle className="h-4 w-4" aria-hidden="true" />
              Cancel
            </button>
          </div>
        )}
      </div>
    </article>
  )
}

export function StudentReservePage() {
  const [labs, setLabs] = useState([])
  const [reservations, setReservations] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [notice, setNotice] = useState('')
  const [reservationAccessError, setReservationAccessError] = useState('')
  const [activeModal, setActiveModal] = useState('')
  const [showApprovalWarning, setShowApprovalWarning] = useState(false)
  const [reservationToCancel, setReservationToCancel] = useState(null)
  const [isCancelling, setIsCancelling] = useState(false)
  const [cancelError, setCancelError] = useState('')

  const loadData = useCallback(async () => {
    setLoading(true)
    setLoadError('')
    setReservationAccessError('')
    try {
      const [labsResponse, reservationsResponse] = await Promise.all([
        api.get('/labs'),
        api.get('/labs/reservations/my'),
      ])
      setLabs(labsResponse.data)
      setReservations(reservationsResponse.data)
    } catch (error) {
      setLoadError(
        getErrorMessage(error, 'Unable to load reservation details.'),
      )
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadData()
  }, [loadData])

  useEffect(() => {
    if (
      !activeModal &&
      !notice &&
      !showApprovalWarning &&
      !reservationToCancel
    ) {
      return undefined
    }
    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && !isCancelling) {
        setActiveModal('')
        setNotice('')
        setShowApprovalWarning(false)
        setReservationToCancel(null)
        setCancelError('')
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [
    activeModal,
    isCancelling,
    notice,
    reservationToCancel,
    showApprovalWarning,
  ])

  const handleCreated = async () => {
    setActiveModal('')
    setNotice('Lab reservation submitted for review.')
    await loadData()
  }

  const confirmCancelReservation = async () => {
    if (!reservationToCancel) return
    setIsCancelling(true)
    setCancelError('')
    try {
      await api.post(
        `/labs/reservations/${reservationToCancel.id}/cancel`,
      )
      setReservations((current) =>
        current.filter(
          (reservation) => reservation.id !== reservationToCancel.id,
        ),
      )
      setReservationToCancel(null)
      await loadData()
    } catch (error) {
      setCancelError(
        getErrorMessage(error, 'Unable to cancel this reservation.'),
      )
    } finally {
      setIsCancelling(false)
    }
  }

  const visibleReservations = reservations.filter(
    (reservation) => reservation.status !== 'cancelled',
  )
  const pendingReservationCount = reservations.filter(
    (reservation) => reservation.status === 'pending',
  ).length

  const handleAddReservation = () => {
    setReservationAccessError('')
    if (loadError) {
      setReservationAccessError(
        'Unable to check pending reservations. Refresh the page and try again.',
      )
      return
    }
    if (pendingReservationCount >= MAX_PENDING_STUDENT_RESERVATIONS) {
      setReservationAccessError(
        'You have 2 pending reservations. Wait for a decision before adding another.',
      )
      return
    }
    if (pendingReservationCount === 0) {
      setShowApprovalWarning(true)
      return
    }
    setActiveModal('reservation')
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setActiveModal('schedules')}
          className="rounded-lg border border-hunter-green/40 bg-white px-4 py-2.5 text-sm font-semibold text-hunter-green transition hover:bg-lime-cream/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-hunter-green"
        >
          Lab Schedules
        </button>
        <button
          type="button"
          onClick={handleAddReservation}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-hunter-green/40 bg-white px-4 py-2.5 text-sm font-semibold text-hunter-green transition hover:bg-lime-cream/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-hunter-green focus-visible:ring-offset-2"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Add Reservation
        </button>
      </div>
      {reservationAccessError && (
        <p
          role="alert"
          className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900"
        >
          {reservationAccessError}
        </p>
      )}

      <section className="rounded-2xl border border-palm-leaf/25 bg-white p-5 shadow-sm md:p-6">
        <div className="mb-5">
          <h2 className="text-lg font-bold text-evergreen">My lab requests</h2>
          <p className="mt-1 text-sm text-hunter-green">
            Track staff decisions and notes for your reservations.
          </p>
        </div>
        {loading ? (
          <p role="status" className="text-sm text-hunter-green">
            Loading your requests…
          </p>
        ) : loadError ? (
          <p className="text-sm text-hunter-green">
            Requests are temporarily unavailable.
          </p>
        ) : visibleReservations.length ? (
          <div className="grid gap-3 lg:grid-cols-2">
            {visibleReservations.map((reservation) => (
              <ReservationCard
                key={reservation.id}
                reservation={reservation}
                onCancel={(item) => {
                  setCancelError('')
                  setReservationToCancel(item)
                }}
              />
            ))}
          </div>
        ) : (
          <p className="rounded-xl border border-dashed border-palm-leaf/35 bg-cornsilk/35 px-4 py-8 text-center text-sm text-hunter-green">
            You haven’t submitted any lab reservations yet.
          </p>
        )}
      </section>

      <PopupPresence show={showApprovalWarning}>
        {showApprovalWarning && (
          <div
            className="fixed inset-0 z-[110] flex items-center justify-center bg-evergreen/50 p-4 md:left-[var(--app-sidebar-width)]"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) {
                setShowApprovalWarning(false)
              }
            }}
          >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="reservation-approval-warning-title"
            aria-describedby="reservation-approval-warning-description"
            className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-5 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2
                  id="reservation-approval-warning-title"
                  className="text-lg font-bold text-evergreen"
                >
                  Reservation reminder
                </h2>
                <p
                  id="reservation-approval-warning-description"
                  className="mt-2 text-sm leading-6 text-hunter-green"
                >
                  TRIL Advisor review comes first, followed by Custodian
                  approval.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowApprovalWarning(false)}
                aria-label="Close approval reminder"
                className="rounded-lg p-2 text-hunter-green transition hover:bg-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-hunter-green"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowApprovalWarning(false)}
                className="rounded-lg border border-palm-leaf/40 px-4 py-2 text-sm font-semibold text-evergreen transition hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-hunter-green"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowApprovalWarning(false)
                  setActiveModal('reservation')
                }}
                className="rounded-lg bg-hunter-green px-4 py-2 text-sm font-semibold text-white transition hover:bg-evergreen focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-hunter-green focus-visible:ring-offset-2"
              >
                Continue
              </button>
            </div>
          </section>
          </div>
        )}
      </PopupPresence>

      <PopupPresence show={Boolean(reservationToCancel)}>
        {reservationToCancel && (
          <div
            className="fixed inset-0 z-[120] flex items-center justify-center bg-evergreen/50 p-4 md:left-[var(--app-sidebar-width)]"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget && !isCancelling) {
                setReservationToCancel(null)
                setCancelError('')
              }
            }}
          >
          <section
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="cancel-reservation-title"
            aria-describedby="cancel-reservation-description"
            className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-5 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2
                  id="cancel-reservation-title"
                  className="text-lg font-bold text-evergreen"
                >
                  Cancel Reservation?
                </h2>
                <p
                  id="cancel-reservation-description"
                  className="mt-2 text-sm leading-6 text-hunter-green"
                >
                  This reservation will be cancelled and removed from My Lab
                  Requests.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (!isCancelling) {
                    setReservationToCancel(null)
                    setCancelError('')
                  }
                }}
                aria-label="Close cancel reservation confirmation"
                disabled={isCancelling}
                className="rounded-lg p-2 text-hunter-green transition hover:bg-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-hunter-green disabled:opacity-50"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            {cancelError && (
              <p
                role="alert"
                className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
              >
                {cancelError}
              </p>
            )}
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setReservationToCancel(null)
                  setCancelError('')
                }}
                disabled={isCancelling}
                className="rounded-lg border border-palm-leaf/40 px-4 py-2 text-sm font-semibold text-evergreen transition hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-hunter-green disabled:cursor-not-allowed disabled:opacity-50"
              >
                Keep
              </button>
              <button
                type="button"
                onClick={confirmCancelReservation}
                disabled={isCancelling}
                className="rounded-lg bg-red-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-red-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-300 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isCancelling ? 'Cancelling…' : 'Cancel'}
              </button>
            </div>
          </section>
          </div>
        )}
      </PopupPresence>

      <PopupPresence show={Boolean(notice)}>
        {notice && (
          <div
            className="fixed inset-0 z-[110] flex items-center justify-center bg-evergreen/50 p-4 md:left-[var(--app-sidebar-width)]"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setNotice('')
            }}
          >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="reservation-success-title"
            aria-describedby="reservation-success-message"
            className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-5 shadow-2xl"
          >
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-700">
                <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <h2
                  id="reservation-success-title"
                  className="text-lg font-bold text-evergreen"
                >
                  Reservation submitted
                </h2>
                <p
                  id="reservation-success-message"
                  className="mt-1 text-sm text-hunter-green"
                >
                  {notice}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setNotice('')}
                aria-label="Close confirmation"
                className="rounded-lg p-2 text-hunter-green transition hover:bg-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-hunter-green"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setNotice('')}
                className="rounded-lg bg-hunter-green px-4 py-2 text-sm font-semibold text-white transition hover:bg-evergreen focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-hunter-green focus-visible:ring-offset-2"
              >
                Done
              </button>
            </div>
          </section>
          </div>
        )}
      </PopupPresence>

      <PopupPresence show={Boolean(activeModal)}>
        {activeModal && (
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-evergreen/50 p-3 md:left-[var(--app-sidebar-width)] md:p-6"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setActiveModal('')
            }}
          >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="student-reservation-modal-title"
            className="flex max-h-[92vh] w-full max-w-7xl flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-2xl"
          >
            <header className="flex shrink-0 items-center justify-between gap-4 border-b border-gray-200 bg-white px-5 py-4">
              <div>
                <h2
                  id="student-reservation-modal-title"
                  className="text-lg font-bold text-evergreen"
                >
                  {activeModal === 'reservation'
                    ? 'Reservation Details'
                    : 'Lab Schedules'}
                </h2>
                <p className="mt-0.5 text-sm text-hunter-green">
                  {activeModal === 'reservation'
                    ? 'Complete the utilization form and submit it for approval.'
                    : 'Choose a floor and room to view its schedule.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveModal('')}
                aria-label="Close dialog"
                className="rounded-lg p-2 text-hunter-green transition hover:bg-palm-leaf/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-hunter-green"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </header>
            <div className={`min-h-0 flex-1 overflow-y-auto p-3 md:p-5 ${activeModal === 'reservation' ? 'bg-gray-50' : 'bg-white'}`}>
              {activeModal === 'reservation' ? (
                <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm md:p-6">
                  {loadError && (
                    <p
                      role="alert"
                      className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
                    >
                      {loadError}
                    </p>
                  )}
                  {loading ? (
                    <p role="status" className="text-sm text-hunter-green">
                      Loading reservation details…
                    </p>
                  ) : !loadError ? (
                    <LabReservationForm
                      labs={labs}
                      onCreated={handleCreated}
                      className="space-y-5"
                    />
                  ) : null}
                </div>
              ) : (
                <ClassSessionsPage inModal />
              )}
            </div>
          </section>
          </div>
        )}
      </PopupPresence>
    </div>
  )
}
