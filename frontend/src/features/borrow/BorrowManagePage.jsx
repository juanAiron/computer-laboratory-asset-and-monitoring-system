import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  CheckCircle2,
  CircleX,
  ChevronDown,
  GraduationCap,
  RefreshCw,
  Search,
  SlidersHorizontal,
  UserRound,
  X,
} from 'lucide-react'
import api from '../../api/client'
import { DropdownSelect } from '../../components/ui/DropdownSelect'
import { PopupPresence } from '../../components/ui/PopupPresence'
import { ToastFeedback } from '../../components/ui/ToastFeedback'
import { useAuth } from '../../hooks/useAuth'
import { ROLES } from '../../utils/roles'
import { ConfirmationModal } from '../assets/ConfirmationModal'

const TABS = [
  { id: 'labs', label: 'Lab reservations' },
  { id: 'items', label: 'Equipment requests' },
  { id: 'loans', label: 'Active checkouts' },
]

const REQUESTER_ROLE_FILTERS = [
  { role: ROLES.STUDENT, label: 'Student', icon: GraduationCap },
  { role: ROLES.INSTRUCTOR, label: 'Instructor', icon: UserRound },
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
  const isDepartmentHead = user?.role === ROLES.DEPT_HEAD
  const [activeTab, setActiveTab] = useState('labs')
  const [labRequests, setLabRequests] = useState([])
  const [reservationHistory, setReservationHistory] = useState([])
  const [borrowRequests, setBorrowRequests] = useState([])
  const [borrowHistory, setBorrowHistory] = useState([])
  const [activeLoans, setActiveLoans] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [pendingLabDecision, setPendingLabDecision] = useState(null)
  const [processingId, setProcessingId] = useState(null)
  const [expandedReservationId, setExpandedReservationId] = useState(null)
  const [hoveredReservationId, setHoveredReservationId] = useState(null)
  const [search, setSearch] = useState('')
  const [historySearch, setHistorySearch] = useState('')
  const [requesterRoleFilter, setRequesterRoleFilter] = useState('')
  const [labFilter, setLabFilter] = useState('')
  const [activityFilter, setActivityFilter] = useState('')
  const [departmentFilter, setDepartmentFilter] = useState('')
  const [showMoreFilters, setShowMoreFilters] = useState(false)
  const [selectedReservationIds, setSelectedReservationIds] = useState(() => new Set())
  const moreFiltersRef = useRef(null)
  const selectVisibleCheckboxRef = useRef(null)

  const loadData = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [labsResult, historyResult, requestsResult, borrowHistoryResult, loansResult] = await Promise.all([
        api.get('/labs/reservations/requests', { params: { status_filter: 'pending' } }),
        api.get('/labs/reservations/history'),
        api.get('/borrow/requests', { params: { status_filter: 'pending' } }),
        api.get('/borrow/history'),
        api.get('/borrow', { params: { active_only: true } }),
      ])
      setLabRequests(labsResult.data)
      setReservationHistory(historyResult.data)
      setSelectedReservationIds((current) => new Set(
        [...current].filter((id) => labsResult.data.some((reservation) => reservation.id === id)),
      ))
      setBorrowRequests(requestsResult.data)
      setBorrowHistory(borrowHistoryResult.data)
      setActiveLoans(loansResult.data)
      return true
    } catch (loadError) {
      setError(getErrorMessage(loadError, 'Unable to load reservation requests.'))
      return false
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadData()
  }, [loadData])

  useEffect(() => {
    if (!showMoreFilters) return undefined
    const handlePointerDown = (event) => {
      const filterPopup = event.target.closest?.(
        '[role="listbox"][aria-label^="Filter reservations by"]',
      )
      if (!moreFiltersRef.current?.contains(event.target) && !filterPopup) {
        setShowMoreFilters(false)
      }
    }
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setShowMoreFilters(false)
    }
    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [showMoreFilters])

  const filteredLabRequests = useMemo(() => {
    const query = search.trim().toLowerCase()
    return labRequests.filter((reservation) => {
      const matchesRole = !requesterRoleFilter
        || reservation.requester_role === requesterRoleFilter
      const matchesLab = !labFilter || String(reservation.lab_room_id) === labFilter
      const matchesActivity = !activityFilter || reservation.activity_type === activityFilter
      const matchesDepartment = !departmentFilter || reservation.department === departmentFilter
      const searchableValues = [
        reservation.lab_code,
        reservation.lab_name,
        reservation.course_name,
        reservation.activity_type,
        reservation.purpose,
        reservation.requester_name,
        reservation.requester_role,
        reservation.department,
        reservation.endorser_name,
        reservation.equipment_brought,
        reservation.remarks,
        ...((reservation.participants || []).flatMap((participant) => [
          participant.id_number,
          participant.name,
        ])),
      ]
      const matchesSearch = !query || searchableValues.some(
        (value) => value?.toLowerCase().includes(query),
      )
      return matchesRole && matchesLab && matchesActivity && matchesDepartment && matchesSearch
    })
  }, [activityFilter, departmentFilter, labFilter, labRequests, requesterRoleFilter, search])

  const labOptions = useMemo(() => [...new Map(labRequests.map((reservation) => [
    String(reservation.lab_room_id),
    {
      value: String(reservation.lab_room_id),
      label: `${reservation.lab_code} · ${reservation.lab_name}`,
    },
  ])).values()], [labRequests])
  const activityOptions = useMemo(
    () => [...new Set(labRequests.map((reservation) => reservation.activity_type).filter(Boolean))].sort(),
    [labRequests],
  )
  const historyActivities = useMemo(() => [
    ...reservationHistory.map((item) => ({
      ...item,
      entity_type: 'lab_reservation',
      historyType: 'Reservation',
    })),
    ...borrowHistory.map((item) => ({ ...item, historyType: 'Equipment' })),
  ].sort((left, right) => (
    new Date(right.created_at).getTime() - new Date(left.created_at).getTime()
    || right.id - left.id
  )), [borrowHistory, reservationHistory])
  const filteredHistory = useMemo(() => {
    const query = historySearch.trim().toLowerCase()
    if (!query) return historyActivities
    return historyActivities.filter((item) => [
      item.historyType,
      item.action,
      item.actor_name,
      item.actor_role,
      item.details,
      item.entity_id == null ? '' : `${item.entity_type} ${item.entity_id}`,
    ].some((value) => value?.toLowerCase().includes(query)))
  }, [historyActivities, historySearch])
  const departmentOptions = useMemo(
    () => [...new Set(labRequests.map((reservation) => reservation.department).filter(Boolean))].sort(),
    [labRequests],
  )

  const selectedVisibleCount = filteredLabRequests.filter(
    (reservation) => selectedReservationIds.has(reservation.id),
  ).length
  const allVisibleReservationsSelected = filteredLabRequests.length > 0
    && selectedVisibleCount === filteredLabRequests.length
  const hiddenSelectionCount = selectedReservationIds.size - selectedVisibleCount
  const activeMoreFilterCount = [labFilter, activityFilter, departmentFilter].filter(Boolean).length
  const hasActiveFilters = Boolean(
    search.trim() || requesterRoleFilter || labFilter || activityFilter || departmentFilter,
  )

  useEffect(() => {
    if (selectVisibleCheckboxRef.current) {
      selectVisibleCheckboxRef.current.indeterminate = (
        selectedVisibleCount > 0 && !allVisibleReservationsSelected
      )
    }
  }, [selectedVisibleCount, allVisibleReservationsSelected])

  function toggleReservationSelection(id) {
    setSelectedReservationIds((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function toggleVisibleReservationSelection() {
    setSelectedReservationIds((current) => {
      const next = new Set(current)
      if (allVisibleReservationsSelected) {
        filteredLabRequests.forEach((reservation) => next.delete(reservation.id))
      } else {
        filteredLabRequests.forEach((reservation) => next.add(reservation.id))
      }
      return next
    })
  }

  function toggleReservationDetails(reservationId) {
    setExpandedReservationId((current) => (
      current === reservationId ? null : reservationId
    ))
  }

  function clearReservationFilters() {
    setSearch('')
    setRequesterRoleFilter('')
    setLabFilter('')
    setActivityFilter('')
    setDepartmentFilter('')
  }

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

  const reviewSelectedLabs = async (decision) => {
    const selectedReservations = labRequests.filter(
      (reservation) => selectedReservationIds.has(reservation.id),
    )
    if (!selectedReservations.length) return

    setProcessingId('lab-bulk')
    setError('')
    setNotice('')
    const failures = []
    let successCount = 0

    for (const reservation of selectedReservations) {
      try {
        await api.post(`/labs/reservations/${reservation.id}/review`, { decision })
        successCount += 1
      } catch (reviewError) {
        failures.push({
          id: reservation.id,
          message: getErrorMessage(reviewError, 'Unable to review this lab reservation.'),
        })
      }
    }

    const refreshed = await loadData()
    const action = decision === 'approve' ? 'approved' : 'denied'
    if (successCount > 0) {
      setNotice(`${successCount} selected lab reservation${successCount === 1 ? '' : 's'} ${action}.`)
    }
    if (failures.length > 0) {
      const refreshMessage = refreshed ? '' : ' The queue could not be refreshed; use Refresh queue to reload it.'
      setError(
        `Unable to ${decision} ${failures.length} of ${selectedReservations.length} selected lab reservations. `
        + `Reservation ${failures[0].id}: ${failures[0].message}${refreshMessage}`,
      )
    } else if (!refreshed) {
      setNotice((current) => [
        current,
        'The queue could not be refreshed; use Refresh queue to reload it.',
      ].filter(Boolean).join(' '))
    }
    setProcessingId(null)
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
    history: historyActivities.length,
    items: borrowRequests.length,
    loans: activeLoans.length,
  }

  return (
    <section className="flex h-full min-h-0 flex-col gap-5 overflow-hidden pb-2">
      <ToastFeedback error={error} success={notice} />

      <div className="grid shrink-0 grid-cols-1 items-center gap-2 border-b border-palm-leaf/20 md:grid-cols-[1fr_auto_1fr]">
        <div className="flex flex-wrap items-center justify-start gap-2 md:col-start-1 md:row-start-1">
          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold transition ${
              activeTab === 'history'
                ? 'border-hunter-green bg-lime-cream/50 text-evergreen'
                : 'border-palm-leaf/30 bg-white text-evergreen hover:bg-lime-cream/50'
            }`}
          >
            History
            {tabCounts.history > 0 && (
              <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-evergreen px-1.5 text-[10px] font-bold leading-none text-white">
                {tabCounts.history}
              </span>
            )}
          </button>
        </div>
        <div className="flex flex-wrap justify-center gap-1 md:col-start-2 md:row-start-1">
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
                <span className="ml-2 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-evergreen px-1.5 text-[10px] font-bold leading-none text-white shadow-sm">
                  {tabCounts[tab.id]}
                </span>
              )}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2 md:col-start-3 md:row-start-1">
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

      <div key={activeTab} className="tab-panel-enter flex min-h-0 flex-1 flex-col">
      {loading ? (
        <div className="flex min-h-0 flex-1 items-center justify-center text-sm text-hunter-green">Loading requests…</div>
      ) : activeTab === 'labs' ? (
        labRequests.length ? (
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-palm-leaf/30 bg-white shadow-sm">
            <div className="shrink-0 border-b border-palm-leaf/20 p-4">
              <div className="flex flex-wrap items-center gap-3">
              <label className="relative block min-w-[220px] flex-1">
                <span className="sr-only">Search lab reservations</span>
                <Search
                  aria-hidden="true"
                  className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-hunter-green"
                />
                <input
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search reservations..."
                  aria-label="Search lab reservations"
                  className="w-full rounded-lg border border-palm-leaf/40 bg-white py-2 pl-9 pr-3 text-sm text-evergreen outline-none focus:border-palm-leaf focus:ring-2 focus:ring-palm-leaf/20"
                />
              </label>
              <div
                role="group"
                aria-label="Filter reservations by requester role"
                className="flex shrink-0 items-center gap-1.5"
              >
                <span className="mr-1 text-xs font-semibold text-hunter-green">Roles</span>
                {REQUESTER_ROLE_FILTERS.map(({ role, label, icon: Icon }) => (
                  <button
                    key={role}
                    type="button"
                    title={label}
                    aria-label={`Filter reservations by ${label}`}
                    aria-pressed={requesterRoleFilter === role}
                    onClick={() => setRequesterRoleFilter(
                      (current) => current === role ? '' : role,
                    )}
                    className={`flex h-9 w-9 items-center justify-center rounded-lg border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hunter-green ${
                      requesterRoleFilter === role
                        ? 'border-gray-400 bg-gray-200 text-gray-700'
                        : 'border-gray-200 bg-white text-gray-500 hover:bg-gray-50'
                    }`}
                  >
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </button>
                ))}
                {requesterRoleFilter && (
                  <button
                    type="button"
                    title="Clear requester role filter"
                    aria-label="Clear requester role filter"
                    onClick={() => setRequesterRoleFilter('')}
                    className="ml-1 flex h-8 w-8 items-center justify-center rounded-full border border-gray-300 text-gray-600 hover:bg-gray-100"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}
              </div>
              <div ref={moreFiltersRef} className="relative shrink-0">
                <button
                  type="button"
                  aria-expanded={showMoreFilters}
                  aria-controls="reservation-more-filters"
                  onClick={() => setShowMoreFilters((open) => !open)}
                  className="inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-normal text-evergreen hover:bg-gray-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hunter-green"
                >
                  <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
                  More filters
                  {activeMoreFilterCount > 0 && (
                    <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-hunter-green px-1 text-[10px] font-semibold text-white">
                      {activeMoreFilterCount}
                    </span>
                  )}
                </button>
                <PopupPresence show={showMoreFilters} duration={160}>
                  {showMoreFilters && (
                    <div
                      id="reservation-more-filters"
                      role="region"
                      aria-label="Additional reservation filters"
                      className="absolute right-0 top-full z-30 mt-2 w-[min(34rem,calc(100vw-2rem))] rounded-xl border border-gray-200 bg-white p-4 shadow-xl"
                    >
                      <div className="mb-3 flex items-center justify-between gap-3">
                        <h3 className="text-sm font-bold text-evergreen">More filters</h3>
                        <button
                          type="button"
                          onClick={clearReservationFilters}
                          disabled={!hasActiveFilters}
                          className="rounded px-2 py-1 text-xs font-semibold text-hunter-green hover:bg-lime-cream disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          Clear filters
                        </button>
                      </div>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <label className="block text-xs font-semibold text-evergreen">
                          Lab
                          <DropdownSelect
                            value={labFilter}
                            onValueChange={setLabFilter}
                            aria-label="Filter reservations by lab"
                            className="mt-1"
                          >
                            <option value="">All labs</option>
                            {labOptions.map(({ value, label }) => (
                              <option key={value} value={value}>{label}</option>
                            ))}
                          </DropdownSelect>
                        </label>
                        <label className="block text-xs font-semibold text-evergreen">
                          Activity type
                          <DropdownSelect
                            value={activityFilter}
                            onValueChange={setActivityFilter}
                            aria-label="Filter reservations by activity type"
                            className="mt-1"
                          >
                            <option value="">All activity types</option>
                            {activityOptions.map((activity) => (
                              <option key={activity} value={activity}>{activity}</option>
                            ))}
                          </DropdownSelect>
                        </label>
                        <label className="block text-xs font-semibold text-evergreen">
                          Department
                          <DropdownSelect
                            value={departmentFilter}
                            onValueChange={setDepartmentFilter}
                            aria-label="Filter reservations by department"
                            className="mt-1"
                          >
                            <option value="">All departments</option>
                            {departmentOptions.map((department) => (
                              <option key={department} value={department}>{department}</option>
                            ))}
                          </DropdownSelect>
                        </label>
                      </div>
                    </div>
                  )}
                </PopupPresence>
              </div>
              <div
                role="status"
                aria-label={`${filteredLabRequests.length} lab reservations`}
                className="inline-flex h-10 shrink-0 items-center gap-2 rounded-lg border border-palm-leaf/20 bg-white px-3 shadow-sm"
              >
                <span className="text-lg font-bold leading-tight text-evergreen">
                  {filteredLabRequests.length}
                </span>
                <span className="whitespace-nowrap text-xs text-hunter-green">Reservations</span>
              </div>
              </div>
              {selectedReservationIds.size > 0 && (
                <div
                  role="toolbar"
                  aria-label="Selected reservations"
                  className="mt-3 flex flex-wrap items-center gap-3 rounded-lg bg-lime-cream/50 p-2"
                >
                  <span className="pl-1 text-sm font-semibold text-evergreen">
                    {selectedReservationIds.size} selected
                    {hiddenSelectionCount > 0 ? ` (${hiddenSelectionCount} hidden by filters)` : ''}
                  </span>
                  {canReview && (
                    <>
                      <button
                        type="button"
                        disabled={processingId !== null}
                        onClick={() => setPendingLabDecision('deny')}
                        aria-label={`Deny ${selectedReservationIds.size} selected reservations`}
                        className="rounded-lg border border-red-300 bg-white px-3 py-2 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                      >
                        {processingId === 'lab-bulk' ? 'Denying...' : `Deny (${selectedReservationIds.size})`}
                      </button>
                      <button
                        type="button"
                        disabled={processingId !== null}
                        onClick={() => setPendingLabDecision('approve')}
                        aria-label={`Approve ${selectedReservationIds.size} selected reservations`}
                        className="rounded-lg bg-hunter-green px-3 py-2 text-sm font-semibold text-white hover:bg-evergreen disabled:opacity-50"
                      >
                        {processingId === 'lab-bulk' ? 'Approving...' : `Approve (${selectedReservationIds.size})`}
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    disabled={processingId !== null}
                    onClick={() => setSelectedReservationIds(new Set())}
                    className="ml-auto rounded-lg px-3 py-2 text-sm font-semibold text-hunter-green hover:bg-white disabled:opacity-50"
                  >
                    Clear selection
                  </button>
                </div>
              )}
            </div>
            <div
              role="region"
              aria-label="Lab reservation requests table"
              tabIndex={0}
              className="min-h-0 flex-1 overflow-x-auto overflow-y-hidden focus-visible:outline focus-visible:outline-2 focus-visible:outline-palm-leaf"
            >
              <div className="flex h-full min-w-[1088px] flex-col">
                <table className="w-full shrink-0 table-fixed text-left text-sm">
                  <colgroup>
                    <col className="w-12" />
                    <col className="w-36" />
                    <col className="w-52" />
                    <col className="w-48" />
                    <col className="w-56" />
                    {!isDepartmentHead && <col className="w-36" />}
                    <col className="w-12" />
                  </colgroup>
                  <thead className="border-b border-palm-leaf/20 bg-gray-100 text-evergreen shadow-sm">
                  <tr>
                    <th scope="col" className="px-3 py-3">
                      <input
                        ref={selectVisibleCheckboxRef}
                        type="checkbox"
                        checked={allVisibleReservationsSelected}
                        disabled={filteredLabRequests.length === 0 || processingId !== null}
                        aria-label="Select all visible lab reservations"
                        onChange={toggleVisibleReservationSelection}
                        className="h-4 w-4 accent-hunter-green"
                      />
                    </th>
                    <th scope="col" className="px-4 py-3 font-semibold">Lab</th>
                    <th scope="col" className="px-4 py-3 font-semibold">Course / activity</th>
                    <th scope="col" className="px-4 py-3 font-semibold">Requested by</th>
                    <th scope="col" className="px-4 py-3 font-semibold">Schedule</th>
                    {!isDepartmentHead && (
                      <th scope="col" className="px-4 py-3 text-center font-semibold">Actions</th>
                    )}
                    <th scope="col" aria-label="Toggle reservation details" className="px-2 py-3">
                      <span className="sr-only">Toggle reservation details</span>
                    </th>
                  </tr>
                  </thead>
                </table>
                <div
                  role="region"
                  aria-label="Scrollable lab reservation rows"
                  className="min-h-0 flex-1 overflow-y-auto"
                >
                  <table className="w-full table-fixed text-left text-sm">
                    <colgroup>
                      <col className="w-12" />
                      <col className="w-36" />
                      <col className="w-52" />
                      <col className="w-48" />
                      <col className="w-56" />
                      {!isDepartmentHead && <col className="w-36" />}
                      <col className="w-12" />
                    </colgroup>
                    <tbody
                      className="text-evergreen"
                      onMouseLeave={() => setHoveredReservationId(null)}
                    >
                  {filteredLabRequests.length === 0 ? (
                    <tr>
                      <td colSpan={isDepartmentHead ? 6 : 7} className="px-4 py-8 text-center text-hunter-green">
                        No lab reservations match these filters.
                      </td>
                    </tr>
                  ) : filteredLabRequests.map((reservation) => {
                    const isExpanded = expandedReservationId === reservation.id
                    const isCardHovered = hoveredReservationId === reservation.id
                    const isBusy = processingId === `lab-${reservation.id}`
                    const detailsId = `lab-reservation-details-${reservation.id}`
                    return (
                      <Fragment key={reservation.id}>
                        <tr
                          tabIndex={0}
                          aria-label={`${isExpanded ? 'Hide' : 'Show'} details for reservation ${reservation.lab_code}, ${reservation.course_name}`}
                          aria-expanded={isExpanded}
                          aria-controls={detailsId}
                          onClick={(event) => {
                            const clickedControl = event.target instanceof Element
                              && event.target.closest(
                                'button, input, select, textarea, a, [role="combobox"], [role="option"], [role="listbox"], [role="menuitem"], [contenteditable="true"]',
                              )
                            if (!clickedControl) toggleReservationDetails(reservation.id)
                          }}
                          onKeyDown={(event) => {
                            if (
                              event.target === event.currentTarget &&
                              (event.key === 'Enter' || event.key === ' ')
                            ) {
                              event.preventDefault()
                              toggleReservationDetails(reservation.id)
                            }
                          }}
                          onMouseEnter={() => setHoveredReservationId(reservation.id)}
                          className={`align-middle cursor-pointer transition-colors hover:bg-gray-100 focus-visible:bg-gray-100 ${
                            isExpanded && isCardHovered ? 'bg-gray-100' : ''
                          } ${
                            isExpanded ? '' : 'border-b border-palm-leaf/15'
                          }`}
                        >
                          <td className="px-3 py-3">
                            <input
                              type="checkbox"
                              checked={selectedReservationIds.has(reservation.id)}
                              disabled={processingId !== null}
                              aria-label={`Select reservation ${reservation.id} for ${reservation.requester_name}`}
                              onChange={() => toggleReservationSelection(reservation.id)}
                              className="h-4 w-4 accent-hunter-green"
                            />
                          </td>
                          <td className="px-4 py-3">
                            <p className="font-semibold">{reservation.lab_code}</p>
                            <p className="mt-0.5 text-xs text-hunter-green">{reservation.lab_name}</p>
                          </td>
                          <td className="px-4 py-3">
                            <p className="font-semibold">{reservation.course_name}</p>
                            <p className="mt-0.5 line-clamp-2 text-xs text-hunter-green">
                              {reservation.activity_type} · {reservation.purpose}
                            </p>
                          </td>
                          <td className="px-4 py-3">
                            <p className="font-medium">{reservation.requester_name}</p>
                            <p className="mt-0.5 text-xs capitalize text-hunter-green">{reservation.requester_role}</p>
                          </td>
                          <td className="px-4 py-3 text-xs text-hunter-green">
                            <p>From: {formatDateTime(reservation.start_at)}</p>
                            <p className="mt-1">Until: {formatDateTime(reservation.end_at)}</p>
                          </td>
                          {!isDepartmentHead && (
                            <td className="px-2 py-3">
                              {canReview ? (
                                <div className="flex items-center justify-center gap-2">
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => reviewLab(reservation, 'deny')}
                                    aria-label={`Deny reservation ${reservation.id}`}
                                    className="min-w-16 rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-700 transition hover:bg-red-50 disabled:opacity-50"
                                  >
                                    Deny
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => reviewLab(reservation, 'approve')}
                                    aria-label={`Approve reservation ${reservation.id}`}
                                    className="min-w-16 rounded-lg bg-hunter-green px-3 py-2 text-xs font-semibold text-white transition hover:bg-evergreen disabled:opacity-50"
                                  >
                                    Approve
                                  </button>
                                </div>
                              ) : (
                                <div className="flex items-center gap-2">
                                  <span className="text-xs text-hunter-green">View only</span>
                                </div>
                              )}
                            </td>
                          )}
                          <td className="px-2 py-3 text-center">
                            {!isExpanded && (
                              <button
                                type="button"
                                aria-expanded={false}
                                aria-controls={detailsId}
                                aria-label={`Expand details for reservation ${reservation.id}`}
                                onClick={() => toggleReservationDetails(reservation.id)}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-full text-hunter-green transition hover:bg-gray-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hunter-green"
                              >
                                <ChevronDown className="h-4 w-4 transition-transform" aria-hidden="true" />
                              </button>
                            )}
                          </td>
                        </tr>
                        <tr
                          id={detailsId}
                          aria-hidden={!isExpanded}
                          onMouseEnter={() => setHoveredReservationId(reservation.id)}
                          className={`${isExpanded ? 'border-b border-palm-leaf/15' : 'border-0'} ${
                            isExpanded && isCardHovered ? 'bg-gray-100' : ''
                          }`}
                        >
                          <td colSpan={isDepartmentHead ? 6 : 7} className="p-0">
                            <div
                              role="region"
                              aria-label={`Details for reservation ${reservation.id}`}
                              className={`grid overflow-hidden transition-[grid-template-rows,opacity] duration-300 ease-in-out ${
                                isExpanded
                                  ? 'grid-rows-[1fr] opacity-100'
                                  : 'grid-rows-[0fr] opacity-0'
                              }`}
                            >
                              <div className="min-h-0 overflow-hidden">
                                <dl className="grid grid-cols-[3fr_9fr_13fr_12fr_14fr_9fr_3fr] gap-y-3 py-3 text-xs">
                                  <div className="col-start-2 row-start-1 min-w-0 px-4">
                                    <dt className="font-semibold text-evergreen">Attendees</dt>
                                    <dd className="mt-1 break-words text-hunter-green">{reservation.attendee_count}</dd>
                                  </div>
                                  <div className="col-start-3 row-start-1 min-w-0 px-4">
                                    <dt className="font-semibold text-evergreen">Department</dt>
                                    <dd className="mt-1 break-words text-hunter-green">{reservation.department}</dd>
                                  </div>
                                  <div className="col-start-4 row-start-1 min-w-0 px-4">
                                    <dt className="font-semibold text-evergreen">Endorser</dt>
                                    <dd className="mt-1 break-words text-hunter-green">{reservation.endorser_name}</dd>
                                  </div>
                                  <div className="col-start-5 row-start-1 min-w-0 px-4">
                                    <dt className="font-semibold text-evergreen">Equipment or gadgets</dt>
                                    <dd className="mt-1 break-words text-hunter-green">
                                      {reservation.equipment_brought || 'None'}
                                    </dd>
                                  </div>
                                  <div className="col-start-2 col-span-5 row-start-2 min-w-0 px-4">
                                    <dt className="mb-2 flex items-center gap-2 font-semibold text-evergreen">
                                      <span>Participants</span>
                                      <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-palm-leaf/15 px-1.5 text-[10px] font-bold text-evergreen">
                                        {reservation.participants?.length ?? 0}
                                      </span>
                                    </dt>
                                    {reservation.participants?.length > 0 && (
                                      <dd className="mt-1">
                                        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-6">
                                          {reservation.participants.map((participant) => (
                                            <li
                                              key={`${participant.id_number}-${participant.name}`}
                                              className="flex min-w-0 flex-col gap-0.5 rounded-lg border border-palm-leaf/20 bg-white px-3 py-2 shadow-sm"
                                            >
                                              <span className="break-all text-[10px] font-semibold tracking-wide text-evergreen">
                                                {participant.id_number}
                                              </span>
                                              <span className="break-words text-hunter-green">
                                                {participant.name}
                                              </span>
                                            </li>
                                          ))}
                                        </ul>
                                      </dd>
                                    )}
                                  </div>
                                  {reservation.remarks && (
                                    <div className="col-start-2 col-span-4 row-start-3 min-w-0 px-4">
                                      <dt className="font-semibold text-evergreen">Requester remarks</dt>
                                      <dd className="mt-1 break-words text-hunter-green">{reservation.remarks}</dd>
                                    </div>
                                  )}
                                </dl>
                                <div className="flex justify-end px-4 pb-3">
                                  <button
                                    type="button"
                                    aria-expanded
                                    aria-controls={detailsId}
                                    aria-label={`Collapse details for reservation ${reservation.id}`}
                                    onClick={() => toggleReservationDetails(reservation.id)}
                                    className="inline-flex h-8 w-8 items-center justify-center rounded-full text-hunter-green transition hover:bg-gray-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hunter-green"
                                  >
                                    <ChevronDown className="h-4 w-4 rotate-180 transition-transform" aria-hidden="true" />
                                  </button>
                                </div>
                              </div>
                            </div>
                          </td>
                        </tr>
                      </Fragment>
                    )
                  })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="min-h-0 flex-1 overflow-y-auto">
            <EmptyQueue title="No lab requests waiting" detail="New student and instructor lab reservations will appear here for review." />
          </div>
        )
      ) : activeTab === 'history' ? (
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-palm-leaf/30 bg-white shadow-sm">
          <div className="flex shrink-0 flex-wrap items-center gap-3 border-b border-palm-leaf/20 p-4">
            <label className="relative block min-w-[220px] flex-1">
              <span className="sr-only">Search reservation and equipment history</span>
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-hunter-green" aria-hidden="true" />
              <input
                type="search"
                value={historySearch}
                onChange={(event) => setHistorySearch(event.target.value)}
                placeholder="Search history..."
                className="w-full rounded-lg border border-palm-leaf/30 bg-white py-2 pl-9 pr-3 text-sm text-evergreen outline-none focus:border-palm-leaf focus:ring-2 focus:ring-palm-leaf/20"
              />
            </label>
            <div
              role="status"
              aria-label={`${filteredHistory.length} history activities`}
              className="inline-flex h-10 shrink-0 items-center gap-2 rounded-lg border border-palm-leaf/20 bg-white px-3 shadow-sm"
            >
              <span className="text-lg font-bold leading-tight text-evergreen">
                {filteredHistory.length}
              </span>
              <span className="whitespace-nowrap text-xs text-hunter-green">Activities</span>
            </div>
          </div>
          <div
            role="region"
            aria-label="History table"
            className="min-h-0 flex-1 overflow-auto"
          >
            <table className="w-full min-w-[820px] table-fixed border-collapse text-left text-sm">
              <colgroup>
                <col className="w-56" />
                <col className="w-32" />
                <col className="w-[20%]" />
                <col className="w-[22%]" />
                <col />
              </colgroup>
              <thead className="sticky top-0 z-10 border-b border-palm-leaf/20 bg-gray-100 text-evergreen shadow-sm">
                <tr>
                  <th scope="col" className="px-4 py-3">Date &amp; time</th>
                  <th scope="col" className="px-4 py-3">Type</th>
                  <th scope="col" className="px-4 py-3">Activity</th>
                  <th scope="col" className="px-4 py-3">Performed by</th>
                  <th scope="col" className="px-4 py-3">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-palm-leaf/15 text-evergreen">
                {filteredHistory.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-hunter-green">
                      {historySearch
                        ? 'No activities match your search.'
                        : 'No reservation or equipment activity has been recorded yet.'}
                    </td>
                  </tr>
                ) : filteredHistory.map((item) => (
                  <tr key={item.id} className="align-top">
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-hunter-green">
                      {formatDateTime(item.created_at)}
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold text-hunter-green">
                      {item.historyType}
                    </td>
                    <td className="px-4 py-3 font-semibold">
                      {item.action
                        .replace(/^LAB_RESERVATION_/, 'Reservation ')
                        .replace(/^BORROW_REQUEST_/, 'Equipment request ')
                        .replace(/^ASSET_/, 'Equipment ')
                        .replaceAll('_', ' ')
                        .toLowerCase()
                        .replace(/^\w/, (letter) => letter.toUpperCase())}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium">{item.actor_name || 'System'}</p>
                      {item.actor_role && (
                        <p className="mt-0.5 text-xs capitalize text-hunter-green">
                          {item.actor_role.replaceAll('_', ' ')}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-hunter-green">
                      {item.details || '—'}
                      {item.entity_id != null && (
                        <span className="mt-0.5 block text-xs">
                          {item.entity_type === 'lab_reservation'
                            ? 'Reservation'
                            : item.entity_type === 'borrow_request' ? 'Request' : 'Checkout'} #{item.entity_id}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : activeTab === 'items' ? (
        borrowRequests.length ? (
          <div className="min-h-0 flex-1 overflow-y-auto">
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
          </div>
        ) : (
          <div className="min-h-0 flex-1 overflow-y-auto">
            <EmptyQueue title="No equipment requests waiting" detail="Instructor requests for available inventory will show here." />
          </div>
        )
      ) : activeLoans.length ? (
        <div className="min-h-0 flex-1 overflow-auto rounded-2xl border border-palm-leaf/20 bg-white shadow-sm">
          <div className={`hidden ${isDepartmentHead ? 'grid-cols-[1.4fr_1fr_1fr_1fr]' : 'grid-cols-[1.4fr_1fr_1fr_1fr_auto]'} gap-3 border-b border-palm-leaf/15 bg-cornsilk/60 px-5 py-3 text-xs font-semibold uppercase tracking-wide text-hunter-green md:grid`}>
            <span>Item</span><span>Borrower</span><span>Checked out</span><span>Due back</span>{!isDepartmentHead && <span>Action</span>}
          </div>
          <div className="divide-y divide-palm-leaf/15">
            {activeLoans.map((loan) => (
              <div key={loan.id} className={`grid gap-3 px-4 py-4 ${isDepartmentHead ? 'md:grid-cols-[1.4fr_1fr_1fr_1fr]' : 'md:grid-cols-[1.4fr_1fr_1fr_1fr_auto]'} md:items-center md:px-5`}>
                <div>
                  <p className="font-semibold text-evergreen">{loan.asset_name}</p>
                  <p className="text-xs text-hunter-green">{loan.asset_tag || 'No asset tag'}</p>
                </div>
                <div className="text-sm text-evergreen">{loan.borrower_name}</div>
                <div className="text-xs text-hunter-green"><span className="md:hidden">Out: </span>{formatDateTime(loan.borrowed_at)}</div>
                <div className={`text-xs font-semibold ${loan.is_overdue ? 'text-red-700' : 'text-hunter-green'}`}>
                  <span className="md:hidden">Due: </span>{formatDateTime(loan.due_at)}{loan.is_overdue ? ' · Overdue' : ''}
                </div>
                {!isDepartmentHead && (
                  canReturn ? (
                    <button
                      type="button"
                      onClick={() => returnLoan(loan)}
                      disabled={processingId === `return-${loan.id}`}
                      className="rounded-lg border border-palm-leaf/30 px-3 py-2 text-xs font-semibold text-evergreen transition hover:bg-lime-cream/50 disabled:opacity-50"
                    >
                      {processingId === `return-${loan.id}` ? 'Saving…' : 'Record return'}
                    </button>
                  ) : <span className="text-xs text-hunter-green">Staff-managed</span>
                )}
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto">
          <EmptyQueue title="No active checkouts" detail="Equipment issued to instructors will be listed here until it is returned." />
        </div>
      )}
      </div>
      {pendingLabDecision && (
        <ConfirmationModal
          title={`${pendingLabDecision === 'approve' ? 'Approve' : 'Deny'} selected reservations?`}
          itemName={`${selectedReservationIds.size} lab reservation${selectedReservationIds.size === 1 ? '' : 's'} will be ${pendingLabDecision === 'approve' ? 'approved' : 'denied'}.`}
          description="Are you sure you want to continue?"
          confirmLabel={`${pendingLabDecision === 'approve' ? 'Approve' : 'Deny'} selected`}
          confirmIcon={pendingLabDecision === 'approve' ? CheckCircle2 : CircleX}
          tone={pendingLabDecision === 'approve' ? 'success' : 'danger'}
          onCancel={() => setPendingLabDecision(null)}
          onConfirm={() => {
            const decision = pendingLabDecision
            setPendingLabDecision(null)
            reviewSelectedLabs(decision)
          }}
        />
      )}
    </section>
  )
}