import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  ArrowUpRight,
  CalendarDays,
  CalendarRange,
  CheckCircle2,
  Clock3,
  MapPin,
  PackageCheck,
  Plus,
  UsersRound,
  X,
} from 'lucide-react'
import api from '../../api/client'
import { DatePicker } from '../../components/ui/DatePicker'
import { DropdownSelect } from '../../components/ui/DropdownSelect'
import { PopupPresence } from '../../components/ui/PopupPresence'
import { TimePicker } from '../../components/ui/TimePicker'
import { LabReservationForm } from '../labs/LabReservationForm'
import { useAuth } from '../../hooks/useAuth'
import { ROLES } from '../../utils/roles'

const TABS = [
  { id: 'reservations', label: 'Lab reservations' },
  { id: 'requests', label: 'Item requests' },
  { id: 'loans', label: 'Borrowing history' },
]

function getErrorMessage(error, fallback) {
  return error.response?.data?.detail || fallback
}

function toLocalDateTimeValue(date) {
  const localTime = new Date(date.getTime() - date.getTimezoneOffset() * 60000)
  return localTime.toISOString().slice(0, 16)
}

function formatDateTime(value) {
  if (!value) return '—'
  return new Date(value).toLocaleString([], {
    dateStyle: 'medium',
    timeStyle: 'short',
  })
}

function statusStyle(status) {
  return {
    pending: 'border-amber-200 bg-amber-50 text-amber-800',
    approved: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    denied: 'border-red-200 bg-red-50 text-red-700',
    cancelled: 'border-gray-200 bg-gray-100 text-gray-600',
  }[status] || 'border-gray-200 bg-gray-100 text-gray-600'
}

function StatusBadge({ status }) {
  return (
    <span className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-semibold capitalize ${statusStyle(status)}`}>
      {status}
    </span>
  )
}

function ModalFrame({ title, description, onClose, children, wide = false, popupPresence = false }) {
  return (
    <div
      data-popup-presence={popupPresence ? 'exiting' : undefined}
      aria-hidden={popupPresence || undefined}
      className="fixed inset-0 z-[90] flex items-center justify-center bg-evergreen/50 p-4 md:left-[var(--app-sidebar-width)]"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="reservation-modal-title"
        onMouseDown={(event) => event.stopPropagation()}
        className={`max-h-[92vh] w-full ${wide ? 'max-w-7xl' : 'max-w-xl'} overflow-y-auto rounded-2xl border border-gray-200 bg-white shadow-2xl`}
      >
        <header className="flex items-start justify-between gap-4 border-b border-gray-200 bg-white px-6 py-5">
          <div>
            <h2 id="reservation-modal-title" className="text-xl font-bold text-evergreen">{title}</h2>
            <p className="mt-1 text-sm text-hunter-green">{description}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="rounded-lg p-2 text-hunter-green transition hover:bg-palm-leaf/15"
          >
            <X className="h-5 w-5" />
          </button>
        </header>
        {children}
      </section>
    </div>
  )
}

function BorrowItemForm({ reservations, onClose, onCreated, popupPresence = false }) {
  const [assets, setAssets] = useState([])
  const [loadingAssets, setLoadingAssets] = useState(true)
  const [assetsError, setAssetsError] = useState('')
  const [form, setForm] = useState({
    asset_id: '',
    reservation_id: '',
    requested_due_at: toLocalDateTimeValue(new Date(Date.now() + 24 * 60 * 60 * 1000)),
    reason: '',
  })
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const inputClass = 'mt-1 w-full rounded-lg border border-palm-leaf/35 bg-white px-3 py-2.5 text-sm font-normal text-evergreen outline-none transition focus:border-hunter-green focus:ring-2 focus:ring-palm-leaf/20'

  useEffect(() => {
    let active = true
    api.get('/borrow/available-assets')
      .then(({ data }) => {
        if (active) setAssets(data)
      })
      .catch((loadError) => {
        if (active) setAssetsError(getErrorMessage(loadError, 'Unable to load available items.'))
      })
      .finally(() => {
        if (active) setLoadingAssets(false)
      })
    return () => {
      active = false
    }
  }, [])

  const approvedReservations = reservations.filter((reservation) => (
    reservation.status === 'approved' && new Date(reservation.end_at) > new Date()
  ))
  const submit = async (event) => {
    event.preventDefault()
    setError('')
    const dueAt = new Date(form.requested_due_at)
    if (!form.asset_id || Number.isNaN(dueAt.valueOf()) || dueAt <= new Date()) {
      setError('Select an item and a future return time.')
      return
    }
    setSubmitting(true)
    try {
      await api.post('/borrow/requests', {
        asset_id: Number(form.asset_id),
        reservation_id: form.reservation_id ? Number(form.reservation_id) : null,
        requested_due_at: dueAt.toISOString(),
        reason: form.reason.trim(),
      })
      await onCreated()
    } catch (submitError) {
      setError(getErrorMessage(submitError, 'Unable to submit the item request.'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <ModalFrame
      title="Borrow an item"
      description="Request available equipment. Staff will confirm the checkout."
      onClose={onClose}
      popupPresence={popupPresence}
    >
      <form onSubmit={submit} className="space-y-4 px-6 py-5">
        {assetsError && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{assetsError}</p>}
        {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        <label className="block text-xs font-semibold text-evergreen">
          Available equipment
          <DropdownSelect
            required
            value={form.asset_id}
            onValueChange={(value) => setForm((current) => ({ ...current, asset_id: value }))}
            className={inputClass}
          >
            <option value="">{loadingAssets ? 'Loading items…' : 'Select an item'}</option>
            {assets.map((asset) => (
              <option key={asset.id} value={asset.id}>
                {asset.name}{asset.asset_tag ? ` · ${asset.asset_tag}` : ''}{asset.category_name ? ` · ${asset.category_name}` : ''}
              </option>
            ))}
          </DropdownSelect>
          {!loadingAssets && !assetsError && assets.length === 0 && (
            <span className="mt-1 block font-normal text-hunter-green">No equipment is available to request right now.</span>
          )}
        </label>
        <label className="block text-xs font-semibold text-evergreen">
          Link to an approved lab reservation <span className="font-normal text-hunter-green">(optional)</span>
          <DropdownSelect
            value={form.reservation_id}
            onValueChange={(value) => setForm((current) => ({ ...current, reservation_id: value }))}
            className={inputClass}
          >
            <option value="">No linked reservation</option>
            {approvedReservations.map((reservation) => (
              <option key={reservation.id} value={reservation.id}>
                {reservation.lab_code} · {reservation.course_name} · {formatDateTime(reservation.start_at)}
              </option>
            ))}
          </DropdownSelect>
        </label>
        <label className="block text-xs font-semibold text-evergreen">
          Return by
          <div className="grid grid-cols-2 gap-2">
            <DatePicker
              id="borrow-due-date"
              label="Return date"
              value={form.requested_due_at.slice(0, 10)}
              minDate={toLocalDateTimeValue(new Date()).slice(0, 10)}
              required
              onValueChange={(date) =>
                setForm((current) => ({
                  ...current,
                  requested_due_at: `${date}T${current.requested_due_at.slice(11, 16)}`,
                }))
              }
              className={inputClass}
            />
            <TimePicker
              id="borrow-due-time"
              label="Return time"
              value={form.requested_due_at.slice(11, 16)}
              maxTime="23:59"
              stepMinutes={1}
              required
              onChange={(time) =>
                setForm((current) => ({
                  ...current,
                  requested_due_at: `${current.requested_due_at.slice(0, 10)}T${time}`,
                }))
              }
            />
          </div>
        </label>
        <label className="block text-xs font-semibold text-evergreen">
          Reason for borrowing
          <textarea
            required
            minLength={5}
            maxLength={2000}
            title="Describe the reason in at least 5 characters."
            rows={3}
            value={form.reason}
            onChange={(event) => setForm((current) => ({ ...current, reason: event.target.value }))}
            onInput={(event) => event.currentTarget.setCustomValidity(
              event.currentTarget.value.trim().length < 5
                ? 'Enter a reason in at least 5 non-space characters.'
                : '',
            )}
            placeholder="Tell staff how the item will be used."
            className={`${inputClass} resize-y`}
          />
        </label>
        <div className="flex items-center justify-between gap-3 border-t border-palm-leaf/20 pt-4">
          <p className="text-xs text-hunter-green">Items are issued after staff approval.</p>
          <button
            type="submit"
            disabled={submitting || loadingAssets || assets.length === 0}
            className="inline-flex items-center gap-2 rounded-lg bg-hunter-green px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-evergreen disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting ? 'Submitting…' : 'Send item request'}
          </button>
        </div>
      </form>
    </ModalFrame>
  )
}

function ReservationCard({ reservation, onCancel, cancelling }) {
  const canCancel = ['pending', 'approved'].includes(reservation.status)
    && new Date(reservation.start_at) > new Date()
  return (
    <article className="rounded-xl border border-palm-leaf/20 bg-white p-4 shadow-sm transition hover:shadow-md sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-hunter-green">{reservation.lab_code} · {reservation.lab_name}</p>
          <h3 className="mt-1 text-base font-bold text-evergreen">{reservation.course_name}</h3>
        </div>
        <StatusBadge status={reservation.status} />
      </div>
      <div className="mt-4 grid gap-2 text-sm text-hunter-green sm:grid-cols-2">
        <p className="flex items-center gap-2"><CalendarDays className="h-4 w-4 text-fern" />{formatDateTime(reservation.start_at)}</p>
        <p className="flex items-center gap-2"><Clock3 className="h-4 w-4 text-fern" />Until {new Date(reservation.end_at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</p>
        <p className="flex items-center gap-2"><UsersRound className="h-4 w-4 text-fern" />{reservation.attendee_count} attendees</p>
        <p className="flex items-center gap-2"><MapPin className="h-4 w-4 text-fern" />{reservation.activity_type}</p>
        <p>Department: {reservation.department}</p>
        <p>Endorser: {reservation.endorser_name}</p>
        {reservation.status === 'approved' && reservation.reviewed_at && (
          <p>Report date: {formatDateTime(reservation.reviewed_at)}</p>
        )}
        <p className="sm:col-span-2">{reservation.purpose}</p>
        <p className="sm:col-span-2">
          Equipment or gadgets: {reservation.equipment_brought || 'None'}
        </p>
        {reservation.remarks && (
          <p className="sm:col-span-2">Remarks: {reservation.remarks}</p>
        )}
      </div>
      {reservation.participants?.length > 0 && (
        <div className="mt-3 rounded-lg bg-cornsilk/50 px-3 py-2 text-xs text-hunter-green">
          <p className="font-semibold text-evergreen">Participants</p>
          <ul className="mt-1 grid gap-1 sm:grid-cols-2">
            {reservation.participants.map((participant) => (
              <li key={`${participant.id_number}-${participant.name}`}>
                {participant.id_number} · {participant.name}
              </li>
            ))}
          </ul>
        </div>
      )}
      {reservation.review_note && (
        <p className="mt-3 rounded-lg bg-cornsilk/70 px-3 py-2 text-xs text-hunter-green">
          <span className="font-semibold text-evergreen">Staff note:</span> {reservation.review_note}
        </p>
      )}
      {canCancel && (
        <div className="mt-4 flex justify-end border-t border-palm-leaf/15 pt-3">
          <button
            type="button"
            onClick={() => onCancel(reservation)}
            disabled={cancelling}
            className="rounded-lg px-3 py-1.5 text-xs font-semibold text-red-700 transition hover:bg-red-50 disabled:opacity-50"
          >
            {cancelling ? 'Cancelling…' : 'Cancel reservation'}
          </button>
        </div>
      )}
    </article>
  )
}

function BorrowRequestCard({ request, onCancel, cancelling }) {
  return (
    <article className="flex flex-col gap-3 rounded-xl border border-palm-leaf/20 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-5">
      <div className="flex min-w-0 items-start gap-3">
        <span className="rounded-xl bg-lime-cream/60 p-2.5 text-hunter-green"><PackageCheck className="h-5 w-5" /></span>
        <div className="min-w-0">
          <h3 className="font-bold text-evergreen">{request.asset_name}</h3>
          <p className="mt-0.5 text-xs text-hunter-green">
            {request.asset_tag || 'No asset tag'} · Return by {formatDateTime(request.requested_due_at)}
          </p>
          <p className="mt-2 text-sm text-hunter-green">{request.reason}</p>
          {request.review_note && <p className="mt-2 text-xs text-hunter-green">Staff note: {request.review_note}</p>}
        </div>
      </div>
      <div className="flex shrink-0 items-center justify-between gap-3 sm:flex-col sm:items-end">
        <StatusBadge status={request.status} />
        {request.status === 'pending' && (
          <button
            type="button"
            onClick={() => onCancel(request)}
            disabled={cancelling}
            className="text-xs font-semibold text-red-700 hover:underline disabled:opacity-50"
          >
            Cancel request
          </button>
        )}
      </div>
    </article>
  )
}

function LoanCard({ loan }) {
  return (
    <article className="flex flex-col gap-3 rounded-xl border border-palm-leaf/20 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-5">
      <div className="flex items-start gap-3">
        <span className="rounded-xl bg-emerald-50 p-2.5 text-emerald-800"><PackageCheck className="h-5 w-5" /></span>
        <div>
          <h3 className="font-bold text-evergreen">{loan.asset_name}</h3>
          <p className="mt-0.5 text-xs text-hunter-green">{loan.asset_tag || 'No asset tag'} · Checked out {formatDateTime(loan.borrowed_at)}</p>
        </div>
      </div>
      <div className="sm:text-right">
        <p className="text-xs text-hunter-green">{loan.returned_at ? 'Returned' : 'Return by'}</p>
        <p className={`mt-0.5 text-sm font-semibold ${loan.is_overdue ? 'text-red-700' : 'text-evergreen'}`}>
          {formatDateTime(loan.returned_at || loan.due_at)}
        </p>
      </div>
    </article>
  )
}

function EmptyState({ icon: Icon, title, detail, action }) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-dashed border-palm-leaf/30 bg-white/70 px-6 py-12 text-center">
      <span className="rounded-2xl bg-lime-cream/60 p-4 text-hunter-green"><Icon className="h-7 w-7" /></span>
      <h3 className="mt-4 text-base font-bold text-evergreen">{title}</h3>
      <p className="mt-1 max-w-md text-sm text-hunter-green">{detail}</p>
      {action}
    </div>
  )
}

export function MyBorrowsPage() {
  const { user } = useAuth()
  const isInstructor = user?.role === ROLES.INSTRUCTOR
  const [labs, setLabs] = useState([])
  const [reservations, setReservations] = useState([])
  const [requests, setRequests] = useState([])
  const [loans, setLoans] = useState([])
  const [activeTab, setActiveTab] = useState('reservations')
  const [modal, setModal] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [cancellingId, setCancellingId] = useState(null)

  const loadData = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const loansCall = api.get('/borrow/my')
      if (isInstructor) {
        const [labResult, reservationResult, requestResult, loanResult] = await Promise.all([
          api.get('/labs'),
          api.get('/labs/reservations/my'),
          api.get('/borrow/requests/my'),
          loansCall,
        ])
        setLabs(labResult.data)
        setReservations(reservationResult.data)
        setRequests(requestResult.data)
        setLoans(loanResult.data)
      } else {
        const { data } = await loansCall
        setLoans(data)
      }
    } catch (loadError) {
      setError(getErrorMessage(loadError, 'Unable to load your reservations.'))
    } finally {
      setLoading(false)
    }
  }, [isInstructor])

  useEffect(() => {
    loadData()
  }, [loadData])

  const upcomingCount = useMemo(
    () => reservations.filter((item) => (
      ['pending', 'approved'].includes(item.status) && new Date(item.start_at) > new Date()
    )).length,
    [reservations],
  )
  const pendingCount = useMemo(
    () => reservations.filter((item) => item.status === 'pending').length
      + requests.filter((item) => item.status === 'pending').length,
    [reservations, requests],
  )
  const activeLoanCount = useMemo(() => loans.filter((loan) => !loan.returned_at).length, [loans])

  const cancelReservation = async (reservation) => {
    if (!window.confirm(`Cancel the reservation for ${reservation.lab_code}?`)) return
    setCancellingId(reservation.id)
    setError('')
    setNotice('')
    try {
      await api.post(`/labs/reservations/${reservation.id}/cancel`)
      setNotice('Lab reservation cancelled.')
      await loadData()
    } catch (cancelError) {
      setError(getErrorMessage(cancelError, 'Unable to cancel this reservation.'))
    } finally {
      setCancellingId(null)
    }
  }

  const cancelBorrowRequest = async (request) => {
    if (!window.confirm(`Cancel the request for ${request.asset_name}?`)) return
    setCancellingId(request.id)
    setError('')
    setNotice('')
    try {
      await api.post(`/borrow/requests/${request.id}/cancel`)
      setNotice('Equipment request cancelled.')
      await loadData()
    } catch (cancelError) {
      setError(getErrorMessage(cancelError, 'Unable to cancel this equipment request.'))
    } finally {
      setCancellingId(null)
    }
  }

  const submitFinished = async (message) => {
    setModal('')
    setNotice(message)
    await loadData()
  }

  return (
    <section className="flex h-full min-h-0 flex-col gap-5 overflow-y-auto pb-5">
      {isInstructor ? (
        <>
          <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-evergreen via-hunter-green to-fern px-6 py-6 text-white shadow-lg sm:px-8 sm:py-8">
            <div className="pointer-events-none absolute -right-8 -top-10 h-48 w-48 rounded-full border-[24px] border-white/10" />
            <div className="pointer-events-none absolute -bottom-16 right-32 h-40 w-40 rounded-full bg-lime-cream/10 blur-2xl" />
            <div className="relative flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
              <div className="max-w-2xl">
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-lime-cream">Plan · Teach · Create</p>
                <h1 className="mt-2 text-2xl font-bold sm:text-3xl">Your next class starts here.</h1>
                <p className="mt-2 max-w-xl text-sm leading-6 text-white/80">
                  Reserve a computer lab for your class, then request the equipment you need—all in one place.
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setModal('reservation')}
                  className="inline-flex items-center gap-2 rounded-lg bg-lime-cream px-4 py-2.5 text-sm font-bold text-evergreen shadow-sm transition hover:bg-white"
                >
                  <CalendarRange className="h-4 w-4" /> Reserve a lab
                </button>
                <button
                  type="button"
                  onClick={() => setModal('borrow')}
                  className="inline-flex items-center gap-2 rounded-lg border border-white/35 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/20"
                >
                  <Plus className="h-4 w-4" /> Borrow an item
                </button>
              </div>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            {[
              { label: 'Upcoming lab reservations', value: upcomingCount, icon: CalendarDays, tone: 'text-hunter-green bg-lime-cream/60' },
              { label: 'Waiting for review', value: pendingCount, icon: Clock3, tone: 'text-amber-800 bg-amber-50' },
              { label: 'Items with you', value: activeLoanCount, icon: PackageCheck, tone: 'text-emerald-800 bg-emerald-50' },
            ].map(({ label, value, icon: Icon, tone }) => (
              <article key={label} className="flex items-center gap-3 rounded-xl border border-palm-leaf/20 bg-white px-4 py-3.5 shadow-sm">
                <span className={`rounded-lg p-2.5 ${tone}`}><Icon className="h-5 w-5" /></span>
                <div>
                  <p className="text-xl font-bold leading-tight text-evergreen">{value}</p>
                  <p className="mt-0.5 text-xs text-hunter-green">{label}</p>
                </div>
              </article>
            ))}
          </div>
        </>
      ) : (
        <div className="rounded-2xl border border-palm-leaf/20 bg-white px-6 py-6 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-fern">My account</p>
          <h1 className="mt-1 text-2xl font-bold text-evergreen">Borrowing history</h1>
          <p className="mt-1 text-sm text-hunter-green">Review items currently checked out to you and your past borrowing activity.</p>
        </div>
      )}

      {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
      {notice && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{notice}</p>}

      {isInstructor && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-palm-leaf/20">
          <div className="flex flex-wrap gap-1">
            {TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`rounded-t-lg px-3 py-2.5 text-sm font-semibold transition ${
                  activeTab === tab.id
                    ? 'border-b-2 border-hunter-green text-evergreen'
                    : 'text-hunter-green hover:bg-white/60'
                }`}
              >
                {tab.label}
                {tab.id === 'requests' && requests.filter((item) => item.status === 'pending').length > 0 && (
                  <span className="ml-2 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] text-amber-900">
                    {requests.filter((item) => item.status === 'pending').length}
                  </span>
                )}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={loadData}
            className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold text-hunter-green transition hover:bg-white"
          >
            Refresh <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {loading ? (
        <div className="flex min-h-48 items-center justify-center text-sm text-hunter-green">Loading reservations…</div>
      ) : isInstructor && activeTab === 'reservations' ? (
        reservations.length ? (
          <div className="grid gap-3 lg:grid-cols-2">
            {reservations.map((reservation) => (
              <ReservationCard
                key={reservation.id}
                reservation={reservation}
                onCancel={cancelReservation}
                cancelling={cancellingId === reservation.id}
              />
            ))}
          </div>
        ) : (
          <EmptyState
            icon={CalendarRange}
            title="No lab reservations yet"
            detail="Reserve a lab for a class or activity. You’ll see its review status here."
            action={(
              <button
                type="button"
                onClick={() => setModal('reservation')}
                className="mt-4 rounded-lg bg-hunter-green px-4 py-2 text-sm font-semibold text-white hover:bg-evergreen"
              >
                Reserve your first lab
              </button>
            )}
          />
        )
      ) : isInstructor && activeTab === 'requests' ? (
        requests.length ? (
          <div className="grid gap-3 lg:grid-cols-2">
            {requests.map((request) => (
              <BorrowRequestCard
                key={request.id}
                request={request}
                onCancel={cancelBorrowRequest}
                cancelling={cancellingId === request.id}
              />
            ))}
          </div>
        ) : (
          <EmptyState
            icon={PackageCheck}
            title="No equipment requests"
            detail="Use Borrow an item to ask staff for equipment for your class."
            action={(
              <button
                type="button"
                onClick={() => setModal('borrow')}
                className="mt-4 rounded-lg bg-hunter-green px-4 py-2 text-sm font-semibold text-white hover:bg-evergreen"
              >
                Borrow an item
              </button>
            )}
          />
        )
      ) : loans.length ? (
        <div className="grid gap-3 lg:grid-cols-2">
          {loans.map((loan) => <LoanCard key={loan.id} loan={loan} />)}
        </div>
      ) : (
        <EmptyState
          icon={CheckCircle2}
          title="No borrowed items"
          detail="Items issued to your account will appear here."
        />
      )}

      <PopupPresence show={modal === 'reservation'}>
        {modal === 'reservation' && (
          <ModalFrame
            title="Reserve a lab"
            description="Choose a room and time for your upcoming class or activity."
            onClose={() => setModal('')}
            wide
          >
          <LabReservationForm
            labs={labs}
            className="space-y-4 px-6 py-5"
            onCreated={() => submitFinished('Lab reservation submitted for review.')}
          />
          </ModalFrame>
        )}
      </PopupPresence>
      <PopupPresence show={modal === 'borrow'}>
        {modal === 'borrow' && (
          <BorrowItemForm
            reservations={reservations}
            onClose={() => setModal('')}
            onCreated={() => submitFinished('Equipment request submitted for staff review.')}
          />
        )}
      </PopupPresence>
    </section>
  )
}