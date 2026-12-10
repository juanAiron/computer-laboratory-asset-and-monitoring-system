import { useEffect, useMemo, useState } from 'react'
import { Search } from 'lucide-react'
import api from '../../api/client'
import { ROLE_LABELS } from '../../utils/roles'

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

export function LogsPage() {
  const [logs, setLogs] = useState([])
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true

    async function loadLogs() {
      setLoading(true)
      try {
        const responses = await Promise.all(
          LOG_CATEGORIES.map((category) => api.get(`/notifications/activity/${category}`)),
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
          setError(requestError.response?.data?.detail || 'Unable to load system logs.')
        }
      } finally {
        if (active) setLoading(false)
      }
    }

    loadLogs()
    return () => {
      active = false
    }
  }, [])

  const filteredLogs = useMemo(() => {
    const query = search.trim().toLowerCase()
    if (!query) return logs
    return logs.filter((item) => [
      item.action,
      item.actor_name,
      item.actor_role,
      item.entity_type,
      item.details,
      CATEGORY_LABELS[item.category],
    ].some((value) => value?.toLowerCase().includes(query)))
  }, [logs, search])

  return (
    <section className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-evergreen">System Logs</h1>
          <p className="mt-1 text-sm text-hunter-green">
            Review recent actions performed across the system.
          </p>
        </div>
        <label className="relative block w-full sm:max-w-sm">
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
      </div>

      <div className="overflow-hidden rounded-xl border border-palm-leaf/25 bg-white shadow-sm">
        {error ? (
          <p role="alert" className="p-6 text-sm text-red-700">{error}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-left text-sm">
              <thead className="bg-cornsilk/70 text-xs uppercase tracking-wide text-hunter-green">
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
                      {search ? 'No logs match your search.' : 'No system logs found.'}
                    </td>
                  </tr>
                ) : filteredLogs.map((item) => (
                  <tr key={item.id} className="align-top hover:bg-cornsilk/30">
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
                    <td className="max-w-md px-4 py-3 text-hunter-green">
                      {item.details || `${item.entity_type}${item.entity_id ? ` #${item.entity_id}` : ''}`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  )
}
