import { useCallback, useEffect, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import api from '../../api/client'
import { useAuth } from '../../hooks/useAuth'
import { ROLES } from '../../utils/roles'

const TABS = [
  { id: 'labs', label: 'Lab reservations' },
  { id: 'items', label: 'Equipment requests' },
  { id: 'loans', label: 'Active checkouts' },
]

function getErrorMessage(error, fallback) {
  return error.response?.data?.detail || fallback
}

function formatDateTime(value) {
  if (!value) return '—'
  return new Date(value).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })
}

function QueueCard({ eyebrow, title, detail, children }) {
  return (
    <article className="rounded-2xl border border-palm-leaf/20 bg-white p-5 shadow-sm transition hover:shadow-md">
      <div className="min-w-0">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-hunter-green">{eyebrow}</p>
        <h3 className="mt-1 text-base font-bold text-evergreen">{title}</h3>
        <p className="mt-1 text-sm leading-5 text-hunter-green">{detail}</p>
      </div>
      {children}
    </article>
  )
}

function EmptyQueue({ title, detail }) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-dashed border-palm-leaf/30 bg-white/70 px-6 py-12 text-center">
      <h3 className="text-base font-bold text-evergreen">{title}</h3>
      <p className="mt-1 max-w-md text-sm text-hunter-green">{detail}</p>
    </div>
  )
}

function ReviewActions({ busy, onApprove, onDeny }) {
  return (
    <div className="mt-4 flex justify-end gap-2 border-t border-palm-leaf/15 pt-3">
      <button
        type="button"
        disabled={busy}
        onClick={onDeny}
        className="rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-700 transition hover:bg-red-50 disabled:opacity-50"
      >
        Deny
      </button>
      <button
        type="button"
        disabled={busy}
        onClick={onApprove}
        className="rounded-lg bg-hunter-green px-3 py-2 text-xs font-semibold text-white transition hover:bg-evergreen disabled:opacity-50"
      >
        Approve
      </button>
    </div>
  )
}

export function BorrowManagePage() {
  const { user } = useAuth()
  const canReview = [
    ROLES.SUPER_ADMIN,
    ROLES.ADMINISTRATOR,
    ROLES.TRIL_ADMIN,
    ROLES.CUSTODIAN,
  ].includes(user?.role)
  const canReturn = [
    ROLES.SUPER_ADMIN,
    ROLES.ADMINISTRATOR,
    ROLES.TRIL_ADMIN,
    ROLES.CUSTODIAN,
  ].includes(user?.role)
  const [activeTab, setActiveTab] = useState('labs')
  const [labRequests, setLabRequests] = useState([])
  const [borrowRequests, setBorrowRequests] = useState([])
  const [activeLoans, setActiveLoans] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [processingId, setProcessingId] = useState(null)

  const loadData = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [labsResult, requestsResult, loansResult] = await Promise.all([
        api.get('/labs/reservations/requests', { params: { status_filter: 'pending' } }),
        api.get('/borrow/requests', { params: { status_filter: 'pending' } }),
        api.get('/borrow', { params: { active_only: true } }),
      ])
      setLabRequests(labsResult.data)
      setBorrowRequests(requestsResult.data)
      setActiveLoans(loansResult.data)
    } catch (loadError) {
      setError(getErrorMessage(loadError, 'Unable to load reservation requests.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadData()
  }, [loadData])

  const reviewLab = async (reservation, decision) => {
    setProcessingId(`lab-${reservation.id}`)
    setError('')
    setNotice('')
    try {
      await api.post(`/labs/reservations/${reservation.id}/review`, { decision })
      setNotice(`Lab reservation ${decision === 'approve' ? 'approved' : 'denied'}.`)
      await loadData()
    } catch (reviewError) {
      setError(getErrorMessage(reviewError, 'Unable to review this lab reservation.'))
    } finally {
      setProcessingId(null)
    }
  }

  const reviewBorrow = async (request, decision) => {
    setProcessingId(`item-${request.id}`)
    setError('')
    setNotice('')
    try {
      await api.post(`/borrow/requests/${request.id}/review`, { decision })
      setNotice(decision === 'approve'
        ? 'Equipment request approved and item issued.'
        : 'Equipment request denied.')
      await loadData()
    } catch (reviewError) {
      setError(getErrorMessage(reviewError, 'Unable to review this equipment request.'))
    } finally {
      setProcessingId(null)
    }
  }

  const returnLoan = async (loan) => {
    if (!window.confirm(`Confirm that ${loan.asset_name} has been returned?`)) return
    setProcessingId(`return-${loan.id}`)
    setError('')
    setNotice('')
    try {
      await api.post(`/borrow/${loan.id}/return`, {})
      setNotice(`${loan.asset_name} marked as returned.`)
      await loadData()
    } catch (returnError) {
      setError(getErrorMessage(returnError, 'Unable to record this return.'))
    } finally {
      setProcessingId(null)
    }
  }

  const tabCounts = {
    labs: labRequests.length,
    items: borrowRequests.length,
    loans: activeLoans.length,
  }

  return (
    <section className="flex h-full min-h-0 flex-col gap-5 overflow-y-auto pb-5">
      {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
      {notice && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{notice}</p>}

      <div className="grid gap-3 sm:grid-cols-3">
        {[
          { label: 'Lab requests to review', value: labRequests.length },
          { label: 'Equipment requests', value: borrowRequests.length },
          { label: 'Items currently checked out', value: activeLoans.length },
        ].map(({ label, value }) => (
          <article key={label} className="rounded-xl border border-palm-leaf/20 bg-white px-4 py-3.5 shadow-sm">
            <div>
              <p className="text-xl font-bold leading-tight text-evergreen">{value}</p>
              <p className="mt-0.5 text-xs text-hunter-green">{label}</p>
            </div>
          </article>
        ))}
      </div>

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
              {tabCounts[tab.id] > 0 && (
                <span className="ml-2 rounded-full bg-lime-cream px-1.5 py-0.5 text-[10px] text-evergreen">{tabCounts[tab.id]}</span>
              )}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-3">
          {!canReview && activeTab !== 'loans' && (
            <span className="text-xs text-hunter-green">View-only access</span>
          )}
          <button
            type="button"
            onClick={loadData}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg border border-palm-leaf/30 bg-white px-3 py-2 text-xs font-semibold text-evergreen transition hover:bg-lime-cream/50 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh queue
          </button>
        </div>
      </div>

      {loading ? (
        <div className="flex min-h-48 items-center justify-center text-sm text-hunter-green">Loading requests…</div>
      ) : activeTab === 'labs' ? (
        labRequests.length ? (
          <div className="grid gap-3 lg:grid-cols-2">
            {labRequests.map((reservation) => (
              <QueueCard
                key={reservation.id}
                eyebrow={`${reservation.lab_code} · ${reservation.lab_name}`}
                title={reservation.course_name}
                detail={`${reservation.activity_type} · ${reservation.purpose}`}
              >
                <div className="mt-4 grid gap-2 rounded-lg bg-cornsilk/70 p-3 text-xs text-hunter-green sm:grid-cols-2">
                  <p>
                    {reservation.requester_name}
                    <span className="ml-1 capitalize">({reservation.requester_role})</span>
                  </p>
                  <p>{reservation.attendee_count} attendees</p>
                  <p>Department: {reservation.department}</p>
                  <p>Endorser: {reservation.endorser_name}</p>
                  <p>Utilization: {formatDateTime(reservation.start_at)}</p>
                  <p>Until: {formatDateTime(reservation.end_at)}</p>
                  <p className="sm:col-span-2">
                    Equipment or gadgets: {reservation.equipment_brought || 'None'}
                  </p>
                  {reservation.remarks && (
                    <p className="sm:col-span-2">
                      Requester remarks: {reservation.remarks}
                    </p>
                  )}
                  {reservation.participants?.length > 0 && (
                    <div className="sm:col-span-2">
                      <p className="mb-1 font-semibold text-evergreen">Participants</p>
                      <ul className="grid gap-1 sm:grid-cols-2">
                        {reservation.participants.map((participant) => (
                          <li key={`${participant.id_number}-${participant.name}`}>
                            {participant.id_number} · {participant.name}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
                {canReview && (
                  <ReviewActions
                    busy={processingId === `lab-${reservation.id}`}
                    onApprove={() => reviewLab(reservation, 'approve')}
                    onDeny={() => reviewLab(reservation, 'deny')}
                  />
                )}
              </QueueCard>
            ))}
          </div>
        ) : (
          <EmptyQueue title="No lab requests waiting" detail="New student and instructor lab reservations will appear here for review." />
        )
      ) : activeTab === 'items' ? (
        borrowRequests.length ? (
          <div className="grid gap-3 lg:grid-cols-2">
            {borrowRequests.map((request) => (
              <QueueCard
                key={request.id}
                eyebrow={request.asset_tag || 'Equipment request'}
                title={request.asset_name}
                detail={request.reason}
              >
                <div className="mt-4 grid gap-2 rounded-lg bg-cornsilk/70 p-3 text-xs text-hunter-green sm:grid-cols-2">
                  <p>{request.requester_name}</p>
                  <p>Return by {formatDateTime(request.requested_due_at)}</p>
                  {request.reservation_id && (
                    <p className="sm:col-span-2">Linked lab reservation #{request.reservation_id}</p>
                  )}
                </div>
                {canReview && (
                  <ReviewActions
                    busy={processingId === `item-${request.id}`}
                    onApprove={() => reviewBorrow(request, 'approve')}
                    onDeny={() => reviewBorrow(request, 'deny')}
                  />
                )}
              </QueueCard>
            ))}
          </div>
        ) : (
          <EmptyQueue title="No equipment requests waiting" detail="Instructor requests for available inventory will show here." />
        )
      ) : activeLoans.length ? (
        <div className="overflow-hidden rounded-2xl border border-palm-leaf/20 bg-white shadow-sm">
          <div className="hidden grid-cols-[1.4fr_1fr_1fr_1fr_auto] gap-3 border-b border-palm-leaf/15 bg-cornsilk/60 px-5 py-3 text-xs font-semibold uppercase tracking-wide text-hunter-green md:grid">
            <span>Item</span><span>Borrower</span><span>Checked out</span><span>Due back</span><span>Action</span>
          </div>
          <div className="divide-y divide-palm-leaf/15">
            {activeLoans.map((loan) => (
              <div key={loan.id} className="grid gap-3 px-4 py-4 md:grid-cols-[1.4fr_1fr_1fr_1fr_auto] md:items-center md:px-5">
                <div>
                  <p className="font-semibold text-evergreen">{loan.asset_name}</p>
                  <p className="text-xs text-hunter-green">{loan.asset_tag || 'No asset tag'}</p>
                </div>
                <div className="text-sm text-evergreen">{loan.borrower_name}</div>
                <div className="text-xs text-hunter-green"><span className="md:hidden">Out: </span>{formatDateTime(loan.borrowed_at)}</div>
                <div className={`text-xs font-semibold ${loan.is_overdue ? 'text-red-700' : 'text-hunter-green'}`}>
                  <span className="md:hidden">Due: </span>{formatDateTime(loan.due_at)}{loan.is_overdue ? ' · Overdue' : ''}
                </div>
                {canReturn ? (
                  <button
                    type="button"
                    onClick={() => returnLoan(loan)}
                    disabled={processingId === `return-${loan.id}`}
                    className="rounded-lg border border-palm-leaf/30 px-3 py-2 text-xs font-semibold text-evergreen transition hover:bg-lime-cream/50 disabled:opacity-50"
                  >
                    {processingId === `return-${loan.id}` ? 'Saving…' : 'Record return'}
                  </button>
                ) : <span className="text-xs text-hunter-green">Staff-managed</span>}
              </div>
            ))}
          </div>
        </div>
      ) : (
        <EmptyQueue title="No active checkouts" detail="Equipment issued to instructors will be listed here until it is returned." />
      )}
    </section>
  )
}