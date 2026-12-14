import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Archive,
  Building2,
  ClipboardCheck,
  GraduationCap,
  Search,
  Shield,
  SlidersHorizontal,
  UserRound,
  Wrench,
  X,
} from 'lucide-react'
import api from '../../api/client'
import { DatePicker } from '../../components/ui/DatePicker'
import { DropdownSelect } from '../../components/ui/DropdownSelect'
import { PopupPresence } from '../../components/ui/PopupPresence'
import { toast } from '../../components/ui/toast'
import { TimePicker } from '../../components/ui/TimePicker'
import { ROLE_LABELS, ROLES } from '../../utils/roles'

const LOG_CATEGORIES = [
  'accounts',
  'reservations',
  'equipment',
  'assets',
  'schedules',
  'other_activity',
]

const CATEGORY_LABELS = {
  accounts: 'Accounts',
  reservations: 'Reservations',
  equipment: 'Equipment',
  assets: 'Assets',
  schedules: 'Schedules',
  other_activity: 'System',
}

const ROLE_FILTERS = [
  { role: ROLES.SUPER_ADMIN, label: ROLE_LABELS[ROLES.SUPER_ADMIN], icon: Shield },
  { role: ROLES.ADMINISTRATOR, label: ROLE_LABELS[ROLES.ADMINISTRATOR], icon: UserRound },
  { role: ROLES.TRIL_ADMIN, label: ROLE_LABELS[ROLES.TRIL_ADMIN], icon: ClipboardCheck },
  { role: ROLES.DEPT_HEAD, label: ROLE_LABELS[ROLES.DEPT_HEAD], icon: Building2 },
  { role: ROLES.CUSTODIAN, label: ROLE_LABELS[ROLES.CUSTODIAN], icon: Wrench },
  { role: ROLES.INSTRUCTOR, label: ROLE_LABELS[ROLES.INSTRUCTOR], icon: UserRound },
  { role: ROLES.STUDENT, label: ROLE_LABELS[ROLES.STUDENT], icon: GraduationCap },
]

const MONTH_OPTIONS = Array.from({ length: 12 }, (_, index) => {
  const value = String(index + 1).padStart(2, '0')
  return {
    value,
    label: new Intl.DateTimeFormat('en-US', { month: 'long' })
      .format(new Date(2000, index, 1)),
  }
})
const CURRENT_YEAR = new Date().getFullYear()
const YEAR_OPTIONS = Array.from(
  { length: 31 },
  (_, index) => String(CURRENT_YEAR - index),
)

function formatAction(action) {
  return action
    .replaceAll('_', ' ')
    .toLowerCase()
    .replace(/^\w/, (letter) => letter.toUpperCase())
}

function formatDate(value) {
  if (!value) return 'Date unavailable'
  return new Date(value).toLocaleString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

function getActor(item) {
  const role = item.actor_role ? ROLE_LABELS[item.actor_role] || item.actor_role : null
  return [item.actor_name || 'System', role].filter(Boolean).join(' · ')
}

function getMonthRange(month) {
  const [year, monthNumber] = month.split('-').map(Number)
  const lastDay = new Date(year, monthNumber, 0).getDate()
  const monthText = String(monthNumber).padStart(2, '0')
  const dayText = String(lastDay).padStart(2, '0')
  return {
    startAt: `${year}-${monthText}-01T00:00`,
    endAt: `${year}-${monthText}-${dayText}T23:59`,
  }
}

function escapeCsvCell(value) {
  const text = String(value ?? '')
  const safeText = /^[\t\r\n ]*[=+\-@]/.test(text) ? `'${text}` : text
  return `"${safeText.replaceAll('"', '""')}"`
}

export function createLogsCsv(logs) {
  const rows = [
    ['Date & Time', 'Activity', 'Category', 'Performed By', 'Details'],
    ...logs.map((item) => [
      item.created_at || '',
      formatAction(item.action),
      CATEGORY_LABELS[item.category] || 'System',
      getActor(item),
      item.details || `${item.entity_type}${item.entity_id ? ` #${item.entity_id}` : ''}`,
    ]),
  ]
  return `\uFEFF${rows.map((row) => row.map(escapeCsvCell).join(',')).join('\r\n')}`
}

export function LogsPage() {
  const [logs, setLogs] = useState([])
  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState('')
  const [monthFilter, setMonthFilter] = useState('')
  const [monthYear, setMonthYear] = useState(String(CURRENT_YEAR))
  const [startAt, setStartAt] = useState('')
  const [endAt, setEndAt] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [showMoreFilters, setShowMoreFilters] = useState(false)
  const [showArchiveDialog, setShowArchiveDialog] = useState(false)
  const [archiveDisposition, setArchiveDisposition] = useState('retain')
  const moreFiltersRef = useRef(null)

  useEffect(() => {
    let active = true

    async function loadLogs() {
      if (startAt && endAt && new Date(startAt) > new Date(endAt)) {
        setError('Start date and time must be before the end date and time.')
        setLoading(false)
        return
      }

      setLoading(true)
      try {
        const params = {}
        if (startAt) params.start_at = new Date(startAt).toISOString()
        if (endAt) {
          const inclusiveEnd = new Date(endAt)
          inclusiveEnd.setSeconds(59, 999)
          params.end_at = inclusiveEnd.toISOString()
        }
        const responses = await Promise.all(
          LOG_CATEGORIES.map((category) => api.get(
            `/notifications/activity/${category}`,
            Object.keys(params).length ? { params } : undefined,
          )),
        )
        if (!active) return
        const items = responses
          .flatMap(({ data }) => data)
          .sort((left, right) => (
            new Date(right.created_at).getTime() - new Date(left.created_at).getTime()
            || right.id - left.id
          ))
        setLogs(items)
        setError('')
      } catch (requestError) {
        if (active) {
          const message = requestError.response?.data?.detail || 'Unable to load system logs.'
          setError(message)
          toast.error(message)
        }
      } finally {
        if (active) setLoading(false)
      }
    }

    loadLogs()
    return () => {
      active = false
    }
  }, [startAt, endAt])

  useEffect(() => {
    if (!showMoreFilters) return undefined
    const handlePointerDown = (event) => {
      const nestedPopup = event.target.closest?.(
        '[role="dialog"][aria-label$="calendar"], [role="listbox"][aria-label$="options"], [role="listbox"][aria-label="Filter logs by month"], [role="listbox"][aria-label="Filter logs by year"]',
      )
      if (!moreFiltersRef.current?.contains(event.target) && !nestedPopup) {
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

  useEffect(() => {
    if (!showArchiveDialog) return undefined
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setShowArchiveDialog(false)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [showArchiveDialog])

  const filteredLogs = useMemo(() => {
    const query = search.trim().toLowerCase()
    const startTimestamp = startAt ? new Date(startAt).getTime() : null
    const endTimestamp = endAt ? new Date(endAt).getTime() + 59999 : null
    return logs.filter((item) => {
      const matchesRole = !roleFilter || item.actor_role === roleFilter
      const createdAt = new Date(item.created_at).getTime()
      const matchesDateTime = Number.isFinite(createdAt)
        && (startTimestamp === null || createdAt >= startTimestamp)
        && (endTimestamp === null || createdAt <= endTimestamp)
      const matchesSearch = !query || [
        item.action,
        item.actor_name,
        item.actor_role,
        item.entity_type,
        item.details,
        CATEGORY_LABELS[item.category],
      ].some((value) => value?.toLowerCase().includes(query))
      return matchesRole && matchesDateTime && matchesSearch
    })
  }, [endAt, logs, roleFilter, search, startAt])
  const displayedLogCount = loading || error ? '—' : filteredLogs.length
  const hasDateFilter = Boolean(monthFilter || startAt || endAt)
  const activeDateFilterCount = monthFilter ? 1 : [startAt, endAt].filter(Boolean).length
  const hasActiveFilters = Boolean(search.trim() || roleFilter || hasDateFilter)

  function clearFilters() {
    setSearch('')
    setRoleFilter('')
    setMonthFilter('')
    setMonthYear(String(CURRENT_YEAR))
    setStartAt('')
    setEndAt('')
  }

  function applyMonthFilter(month, year = monthYear) {
    setMonthYear(year)
    if (!month) {
      setMonthFilter('')
      setStartAt('')
      setEndAt('')
      return
    }

    const selectedMonth = `${year}-${month}`
    const range = getMonthRange(selectedMonth)
    setMonthFilter(selectedMonth)
    setStartAt(range.startAt)
    setEndAt(range.endAt)
  }

  const startDate = startAt.slice(0, 10)
  const startTime = startAt.slice(11, 16)
  const endDate = endAt.slice(0, 10)
  const endTime = endAt.slice(11, 16)

  function archiveLogs() {
    const blob = new Blob([createLogsCsv(filteredLogs)], {
      type: 'text/csv;charset=utf-8',
    })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'TRIL_PORTAL_LOGS.csv'
    document.body.append(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    if (archiveDisposition === 'clear') {
      const archivedLogs = new Set(filteredLogs)
      setLogs((currentLogs) => currentLogs.filter((item) => !archivedLogs.has(item)))
      toast.success(
        `Archived ${filteredLogs.length} logs and cleared them from this table. System audit records were retained.`,
      )
    } else {
      toast.success(`Archived ${filteredLogs.length} logs. They remain in the table.`)
    }
    setShowArchiveDialog(false)
  }

  return (
    <section className="flex h-full min-h-0 flex-col overflow-hidden">
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-palm-leaf/25 bg-white shadow-sm">
        <div className="flex shrink-0 flex-col gap-3 border-b border-palm-leaf/20 px-4 py-3 sm:flex-row sm:items-center">
          <label className="relative block w-full min-w-0 flex-1 sm:max-w-2xl">
            <span className="sr-only">Search logs</span>
            <Search
              aria-hidden="true"
              className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-hunter-green"
            />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search logs..."
              className="w-full rounded-lg border border-palm-leaf/30 bg-white py-2 pl-9 pr-3 text-sm text-evergreen outline-none focus:border-palm-leaf focus:ring-2 focus:ring-palm-leaf/20"
            />
          </label>
          <div
            role="group"
            aria-label="Filter logs by role"
            className="flex shrink-0 items-center gap-1.5"
          >
            <span className="mr-1 text-xs font-semibold text-hunter-green">Roles</span>
            {ROLE_FILTERS.map(({ role, label, icon: Icon }) => (
              <button
                key={role}
                type="button"
                title={label}
                aria-label={`Filter by ${label}`}
                aria-pressed={roleFilter === role}
                onClick={() => setRoleFilter((current) => current === role ? '' : role)}
                className={`flex h-9 w-9 items-center justify-center rounded-lg border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hunter-green ${
                  roleFilter === role
                    ? 'border-gray-400 bg-gray-200 text-gray-700'
                    : 'border-gray-200 bg-white text-gray-500 hover:bg-gray-50'
                }`}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
              </button>
            ))}
            {roleFilter && (
              <button
                type="button"
                title="Clear role filter"
                aria-label="Clear role filter"
                onClick={() => setRoleFilter('')}
                className="ml-1 flex h-8 w-8 items-center justify-center rounded-full border border-gray-300 text-gray-600 hover:bg-gray-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gray-500"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
          <div ref={moreFiltersRef} className="relative shrink-0">
            <button
              type="button"
              aria-expanded={showMoreFilters}
              aria-controls="logs-more-filters"
              onClick={() => setShowMoreFilters((open) => !open)}
              className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-palm-leaf/30 bg-white px-3 py-2 text-sm text-evergreen hover:bg-gray-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hunter-green"
            >
              <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
              More filters
              {activeDateFilterCount > 0 && (
                <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-hunter-green px-1 text-[10px] font-semibold text-white">
                  {activeDateFilterCount}
                </span>
              )}
            </button>
            <PopupPresence show={showMoreFilters} duration={160}>
              {showMoreFilters && (
                <div
                  id="logs-more-filters"
                  role="region"
                  aria-label="Additional log filters"
                  className="absolute right-0 top-full z-30 mt-2 w-[min(42rem,calc(100vw-2rem))] rounded-xl border border-gray-200 bg-white p-4 shadow-xl"
                >
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <h3 className="text-sm font-bold text-evergreen">More filters</h3>
                    <button
                      type="button"
                      onClick={clearFilters}
                      disabled={!hasActiveFilters}
                      className="rounded px-2 py-1 text-xs font-semibold text-hunter-green hover:bg-lime-cream disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Clear filters
                    </button>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="block text-xs font-semibold text-evergreen">
                      Year
                      <DropdownSelect
                        id="logs-filter-year"
                        value={monthYear}
                        onValueChange={(year) => {
                          setMonthYear(year)
                          if (monthFilter) applyMonthFilter(monthFilter.slice(5), year)
                        }}
                        aria-label="Filter logs by year"
                        className="mt-1"
                      >
                        {YEAR_OPTIONS.map((year) => (
                          <option key={year} value={year}>{year}</option>
                        ))}
                      </DropdownSelect>
                    </label>
                    <label className="block text-xs font-semibold text-evergreen">
                      Month
                      <DropdownSelect
                        id="logs-filter-month"
                        value={monthFilter.slice(5)}
                        onValueChange={(month) => applyMonthFilter(month)}
                        aria-label="Filter logs by month"
                        className="mt-1"
                      >
                        <option value="">Select month</option>
                        {MONTH_OPTIONS.map(({ value, label }) => (
                          <option key={value} value={value}>{label}</option>
                        ))}
                      </DropdownSelect>
                    </label>
                    <label className="block text-xs font-semibold text-evergreen">
                      From
                      <div className="mt-1 grid grid-cols-2 gap-2">
                        <DatePicker
                          id="logs-from-date"
                          label="From date"
                          aria-label="Filter logs from date"
                          value={startDate}
                          maxDate={endDate || undefined}
                          onValueChange={(date) => {
                            setMonthFilter('')
                            setStartAt(date ? `${date}T${startTime || '00:00'}` : '')
                          }}
                        />
                        <TimePicker
                          id="logs-from-time"
                          label="From time"
                          value={startTime}
                          minTime="00:00"
                          maxTime={startDate && startDate === endDate && endTime ? endTime : '23:59'}
                          stepMinutes={1}
                          disabled={!startDate}
                          wrapperClassName=""
                          onChange={(time) => {
                            setMonthFilter('')
                            setStartAt(startDate ? `${startDate}T${time}` : '')
                          }}
                        />
                      </div>
                    </label>
                    <label className="block text-xs font-semibold text-evergreen">
                      To
                      <div className="mt-1 grid grid-cols-2 gap-2">
                        <DatePicker
                          id="logs-to-date"
                          label="To date"
                          aria-label="Filter logs to date"
                          value={endDate}
                          minDate={startDate || undefined}
                          onValueChange={(date) => {
                            setMonthFilter('')
                            setEndAt(date ? `${date}T${endTime || '23:59'}` : '')
                          }}
                        />
                        <TimePicker
                          id="logs-to-time"
                          label="To time"
                          value={endTime}
                          minTime={startDate && startDate === endDate && startTime ? startTime : '00:00'}
                          maxTime="23:59"
                          stepMinutes={1}
                          disabled={!endDate}
                          wrapperClassName=""
                          onChange={(time) => {
                            setMonthFilter('')
                            setEndAt(endDate ? `${endDate}T${time}` : '')
                          }}
                        />
                      </div>
                    </label>
                  </div>
                </div>
              )}
            </PopupPresence>
          </div>
          <div className="flex items-center gap-2 sm:ml-auto">
            <div
              role="status"
              aria-label={`${displayedLogCount} Total logs`}
              className="inline-flex h-10 shrink-0 items-center gap-2 rounded-lg border border-palm-leaf/20 bg-white px-3 shadow-sm"
            >
              <span className="text-lg font-bold leading-tight text-evergreen">{displayedLogCount}</span>
              <span className="whitespace-nowrap text-xs text-hunter-green">Total logs</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setArchiveDisposition('retain')
                setShowArchiveDialog(true)
              }}
              disabled={loading || Boolean(error) || filteredLogs.length === 0}
              aria-label="Archive logs"
              className="inline-flex h-10 shrink-0 items-center gap-2 rounded-lg border border-palm-leaf/30 bg-white px-3 text-sm font-medium text-hunter-green transition-colors hover:bg-cornsilk/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hunter-green disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Archive className="h-4 w-4" aria-hidden="true" />
              Archive
            </button>
          </div>
        </div>

        {error ? (
          <p role="alert" className="p-6 text-sm text-red-700">{error}</p>
        ) : (
          <div
            role="region"
            aria-label="System logs table"
            tabIndex={0}
            className="min-h-0 flex-1 overflow-auto focus-visible:outline focus-visible:outline-2 focus-visible:outline-palm-leaf"
          >
            <table className="w-full min-w-[760px] table-fixed border-collapse text-left text-sm">
              <colgroup>
                <col className="w-56" />
                <col className="w-[20%]" />
                <col className="w-[24%]" />
                <col />
              </colgroup>
              <thead className="logs-table-header sticky top-0 z-10 bg-gray-100 text-xs uppercase tracking-wide text-hunter-green">
                <tr>
                  <th scope="col" className="px-4 py-3 font-semibold">Date &amp; time</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Activity</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Performed by</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-palm-leaf/15 text-evergreen">
                {loading ? (
                  <tr><td colSpan="4" className="px-4 py-8 text-center text-hunter-green">Loading logs...</td></tr>
                ) : filteredLogs.length === 0 ? (
                  <tr>
                    <td colSpan="4" className="px-4 py-8 text-center text-hunter-green">
                      {search || roleFilter ? 'No logs match your filters.' : 'No system logs found.'}
                    </td>
                  </tr>
                ) : filteredLogs.map((item) => (
                  <tr key={item.id} className="align-top">
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-hunter-green">
                      {formatDate(item.created_at)}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold">{formatAction(item.action)}</p>
                      <span className="mt-1 inline-block rounded-full bg-palm-leaf/10 px-2 py-0.5 text-[11px] text-hunter-green">
                        {CATEGORY_LABELS[item.category] || 'System'}
                      </span>
                    </td>
                    <td className="px-4 py-3">{getActor(item)}</td>
                    <td className="px-4 py-3 text-hunter-green">
                      {item.details || `${item.entity_type}${item.entity_id ? ` #${item.entity_id}` : ''}`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {showArchiveDialog && (
        <div
          className="fixed inset-0 z-[110] flex items-center justify-center bg-evergreen/50 p-4 md:left-[var(--app-sidebar-width)]"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setShowArchiveDialog(false)
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="archive-logs-title"
            className="w-full max-w-lg rounded-2xl border border-palm-leaf/20 bg-white p-5 shadow-2xl"
          >
            <div className="flex items-start gap-3">
              <div className="min-w-0 flex-1">
                <h2 id="archive-logs-title" className="text-lg font-bold text-evergreen">
                  Archive system logs
                </h2>
                <p className="mt-1 text-sm text-hunter-green">
                  Create a CSV archive of the {filteredLogs.length} log{filteredLogs.length === 1 ? '' : 's'} currently shown.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowArchiveDialog(false)}
                aria-label="Close archive dialog"
                className="rounded-lg p-2 text-hunter-green transition hover:bg-gray-100"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <fieldset className="mt-5 space-y-2">
              <legend className="mb-2 text-sm font-semibold text-evergreen">
                After archiving
              </legend>
              <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-palm-leaf/20 p-3 transition has-[:checked]:border-hunter-green has-[:checked]:bg-lime-cream/40">
                <input
                  type="radio"
                  name="archive-disposition"
                  value="retain"
                  checked={archiveDisposition === 'retain'}
                  onChange={() => setArchiveDisposition('retain')}
                  className="mt-0.5 accent-hunter-green"
                />
                <span>
                  <span className="block text-sm font-semibold text-evergreen">Keep logs in the table</span>
                  <span className="mt-0.5 block text-xs text-hunter-green">
                    The archived copy will be downloaded; the current table stays unchanged.
                  </span>
                </span>
              </label>
              <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-palm-leaf/20 p-3 transition has-[:checked]:border-hunter-green has-[:checked]:bg-lime-cream/40">
                <input
                  type="radio"
                  name="archive-disposition"
                  value="clear"
                  checked={archiveDisposition === 'clear'}
                  onChange={() => setArchiveDisposition('clear')}
                  className="mt-0.5 accent-hunter-green"
                />
                <span>
                  <span className="block text-sm font-semibold text-evergreen">
                    Clear archived logs from this table
                  </span>
                  <span className="mt-0.5 block text-xs text-hunter-green">
                    This only clears the current view. It does not delete system audit records.
                  </span>
                </span>
              </label>
            </fieldset>

            <div className="mt-4 rounded-lg border border-palm-leaf/20 bg-cornsilk/40 px-3 py-2.5 text-xs text-hunter-green">
              <p><span className="font-semibold text-evergreen">File:</span> TRIL_PORTAL_LOGS.csv</p>
              <p className="mt-1">
                <span className="font-semibold text-evergreen">Save location:</span>{' '}
                Your browser&apos;s Downloads folder, unless your browser prompts you to choose a location.
              </p>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowArchiveDialog(false)}
                className="rounded-lg border border-palm-leaf/40 px-4 py-2 text-sm font-semibold text-evergreen transition hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={archiveLogs}
                className="inline-flex items-center gap-2 rounded-lg bg-hunter-green px-4 py-2 text-sm font-semibold text-white transition hover:bg-evergreen"
              >
                <Archive className="h-4 w-4" aria-hidden="true" />
                Archive logs
              </button>
            </div>
          </section>
        </div>
      )}
    </section>
  )
}
