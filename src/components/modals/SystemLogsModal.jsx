import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  CalendarClock,
  Loader2,
  RefreshCw,
  Search,
  ScrollText,
  ShieldAlert,
  X,
} from 'lucide-react'
import Modal from '../Modal'
import {
  fetchAuditLogs,
  fetchSystemLogs,
} from '../../lib/systemLogs'

function formatTimestamp(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return String(value)
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(date)
}

function toUtcIso(value) {
  if (!value) return ''
  const date = new Date(value)
  return Number.isFinite(date.getTime()) ? date.toISOString() : ''
}

function StatusBadge({ status }) {
  const normalized = status.trim().toLowerCase()
  const failed = normalized === 'failed' || normalized === 'error'
  const success = normalized === 'success' || normalized === 'ok' || normalized === 'succeeded'

  return (
    <span
      className={`inline-flex rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide ${
        failed
          ? 'bg-rose-100 text-rose-700'
          : success
            ? 'bg-emerald-100 text-emerald-700'
            : 'bg-slate-100 text-slate-600'
      }`}
    >
      {status || '—'}
    </span>
  )
}

export default function SystemLogsModal({ open, onClose, token, isAdministrator = false }) {
  const controllerRef = useRef(null)
  const [logs, setLogs] = useState([])
  const [logSource, setLogSource] = useState('system')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [failedOnly, setFailedOnly] = useState(false)
  const [username, setUsername] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [activeFilters, setActiveFilters] = useState('')
  const [pagination, setPagination] = useState(null)
  const [currentFilters, setCurrentFilters] = useState({})

  const loadLogs = useCallback(
    async (filters = {}, page = 1) => {
      controllerRef.current?.abort()
      const controller = new AbortController()
      controllerRef.current = controller
      setLoading(true)
      setError('')
      setCurrentFilters(filters)

      try {
        const fetchLogs = logSource === 'audit' ? fetchAuditLogs : fetchSystemLogs
        const result = await fetchLogs(token, {
          page,
          limit: 50,
          ...filters,
          signal: controller.signal,
        })
        if (!controller.signal.aborted) {
          if (logSource === 'audit') {
            setLogs(result.logs)
            setPagination(result.pagination)
          } else {
            setLogs(result)
            setPagination(null)
          }
          setActiveFilters(
            [
              filters.category === 'AUTH' && filters.status === 'failed'
                ? 'Failed login'
                : '',
              filters.username ? `User: ${filters.username}` : '',
              filters.from || filters.to ? 'Time range' : '',
            ]
              .filter(Boolean)
              .join(' · '),
          )
        }
      } catch (loadError) {
        if (loadError?.name !== 'AbortError' && !controller.signal.aborted) {
          setLogs([])
          setPagination(null)
          setError(
            loadError instanceof Error ? loadError.message : 'Unable to load system logs.',
          )
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    },
    [token, logSource],
  )

  useEffect(() => {
    if (!open) return undefined
    if (!isAdministrator) {
      setLogs([])
      setError('System logs are available to Administrators only.')
      return undefined
    }
    if (!token) {
      setLogs([])
      setError('A login token is required to load system logs.')
      return undefined
    }
    loadLogs()
    return () => controllerRef.current?.abort()
  }, [open, token, isAdministrator, loadLogs])

  const applyFilters = () => {
    const fromIso = toUtcIso(from)
    const toIso = toUtcIso(to)
    if ((from && !fromIso) || (to && !toIso)) {
      setError('Enter valid From and To date/time values.')
      return
    }
    if (fromIso && toIso && fromIso > toIso) {
      setError('From date/time must be earlier than To date/time.')
      return
    }

    loadLogs({
      ...(logSource === 'system' && failedOnly
        ? { category: 'AUTH', status: 'failed' }
        : {}),
      ...(username.trim() ? { username: username.trim() } : {}),
      ...(fromIso ? { from: fromIso } : {}),
      ...(toIso ? { to: toIso } : {}),
    }, 1)
  }

  const resetFilters = () => {
    setFailedOnly(false)
    setUsername('')
    setFrom('')
    setTo('')
    setError('')
    loadLogs({}, 1)
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      icon={ScrollText}
      title="System & Edit TempLogs"
      subtitle="Latest authentication, system and temperature edit activity"
      size="max-w-6xl"
      footer={
        <div className="flex items-center justify-between gap-3">
          <span className="text-[10px] text-slate-400">Up to 50 records per page</span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-scada-border bg-scada-card px-3 py-1.5 text-[11px] font-medium text-slate-300 transition hover:bg-scada-border hover:text-white"
          >
            Close
          </button>
        </div>
      }
    >
      <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-3 text-slate-800 shadow-lg sm:p-4">
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
          <div className="flex flex-wrap items-end gap-2">
            <label className="inline-flex h-8 items-center gap-2 text-[9px] font-semibold uppercase tracking-wide text-slate-500">
              <span>Log source</span>
              <select
                value={logSource}
                onChange={(event) => {
                  setLogSource(event.target.value)
                  setFailedOnly(false)
                  setActiveFilters('')
                }}
                disabled={loading}
                className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-[10px] normal-case text-slate-700 outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-100"
              >
                <option value="system">System logs</option>
                <option value="audit">Edit TempLogs</option>
              </select>
            </label>

            {logSource === 'system' && (
            <button
              type="button"
              onClick={() => setFailedOnly((value) => !value)}
              aria-pressed={failedOnly}
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-[10px] font-semibold transition ${
                failedOnly
                  ? 'border-rose-300 bg-rose-100 text-rose-800'
                  : 'border-slate-200 bg-white text-slate-600 hover:border-rose-200 hover:text-rose-700'
              }`}
            >
              <ShieldAlert className="h-3.5 w-3.5" />
              Failed login only
            </button>
            )}

            <label className="min-w-[180px] flex-1 text-[9px] font-semibold uppercase tracking-wide text-slate-500">
              Username
              <div className="mt-1 flex h-8 items-center gap-2 rounded-lg border border-slate-200 bg-white px-2">
                <Search className="h-3.5 w-3.5 text-slate-400" />
                <input
                  value={username}
                  onChange={(event) => setUsername(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') applyFilters()
                  }}
                  placeholder="Admin"
                  className="min-w-0 flex-1 bg-transparent text-[11px] normal-case text-slate-800 outline-none"
                />
                {username && (
                  <button
                    type="button"
                    onClick={() => setUsername('')}
                    aria-label="Clear username"
                    className="text-slate-400 hover:text-slate-700"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </label>

            <label className="text-[9px] font-semibold uppercase tracking-wide text-slate-500">
              From
              <input
                type="datetime-local"
                value={from}
                onChange={(event) => setFrom(event.target.value)}
                className="mt-1 h-8 rounded-lg border border-slate-200 bg-white px-2 text-[10px] normal-case text-slate-700"
              />
            </label>
            <label className="text-[9px] font-semibold uppercase tracking-wide text-slate-500">
              To
              <input
                type="datetime-local"
                value={to}
                onChange={(event) => setTo(event.target.value)}
                className="mt-1 h-8 rounded-lg border border-slate-200 bg-white px-2 text-[10px] normal-case text-slate-700"
              />
            </label>

            <button
              type="button"
              onClick={applyFilters}
              disabled={loading}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-sky-600 px-3 text-[10px] font-semibold text-white transition hover:bg-sky-500 disabled:opacity-50"
            >
              <Search className="h-3.5 w-3.5" />
              Search
            </button>
            <button
              type="button"
              onClick={resetFilters}
              disabled={loading}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-[10px] font-semibold text-slate-600 hover:border-slate-300 disabled:opacity-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Reset
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-[10px] text-slate-500">
            <CalendarClock className="h-3.5 w-3.5 text-sky-600" />
            <span>{activeFilters || 'Latest 50 records'}</span>
          </div>
          <span className="rounded-full bg-slate-100 px-2 py-1 text-[9px] font-bold text-slate-600">
            {pagination?.total ?? logs.length} record{(pagination?.total ?? logs.length) === 1 ? '' : 's'}
          </span>
        </div>

        {error && (
          <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[10px] text-rose-700">
            {error}
          </div>
        )}

        <div className="overflow-x-auto rounded-xl border border-slate-300 bg-white">
          <table className="min-w-[850px] w-full border-collapse bg-white text-left">
            <thead>
              <tr className="border-b border-slate-300 bg-slate-100 text-[9px] uppercase tracking-wider text-slate-700">
                <th className="px-3 py-2 font-bold">
                  {logSource === 'audit' ? 'Edited at' : 'Time'}
                </th>
                <th className="px-3 py-2 font-bold">User</th>
                <th className="px-3 py-2 font-bold">Category</th>
                <th className="px-3 py-2 font-bold">Action</th>
                <th className="px-3 py-2 font-bold">Status</th>
                <th className="px-3 py-2 font-bold">Details</th>
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr>
                  <td colSpan="6" className="px-3 py-10 text-center text-[11px] text-slate-600">
                    <Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin text-sky-600" />
                    Loading {logSource === 'audit' ? 'Edit TempLogs' : 'system logs'}…
                  </td>
                </tr>
              )}
              {!loading && !error && logs.length === 0 && (
                <tr>
                  <td colSpan="6" className="px-3 py-10 text-center text-[11px] text-slate-600">
                    No {logSource === 'audit' ? 'Edit TempLogs' : 'system logs'} match the selected filters.
                  </td>
                </tr>
              )}
              {!loading &&
                logs.map((log) => (
                  <tr key={log.id} className="border-b border-slate-200 text-[10px] text-slate-800 last:border-b-0 hover:bg-sky-50">
                    <td className="whitespace-nowrap px-3 py-2.5 font-mono text-slate-600">
                      {formatTimestamp(log.timestamp)}
                    </td>
                    <td className="px-3 py-2.5 font-semibold">{log.username || '—'}</td>
                    <td className="px-3 py-2.5">{log.category || '—'}</td>
                    <td className="px-3 py-2.5">{log.action || '—'}</td>
                    <td className="px-3 py-2.5">
                      <StatusBadge status={log.status} />
                    </td>
                    <td className="max-w-[360px] px-3 py-2.5">
                      <p className="break-words text-slate-700">
                        {log.details || log.ipAddress || '—'}
                      </p>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>

        {pagination && pagination.totalPages > 1 && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
            <span className="text-[10px] text-slate-600">
              Showing {pagination.from}-{pagination.to} of {pagination.total}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  loadLogs(currentFilters, pagination.prevPage ?? pagination.page - 1)
                }
                disabled={loading || !pagination.hasPrevPage}
                className="inline-flex h-7 items-center gap-1 rounded-lg border border-slate-300 bg-white px-2 text-[10px] font-semibold text-slate-600 transition hover:border-sky-300 hover:text-sky-700 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Previous
              </button>
              <span className="min-w-16 text-center text-[10px] font-semibold text-slate-600">
                Page {pagination.page} / {pagination.totalPages}
              </span>
              <button
                type="button"
                onClick={() =>
                  loadLogs(currentFilters, pagination.nextPage ?? pagination.page + 1)
                }
                disabled={loading || !pagination.hasNextPage}
                className="inline-flex h-7 items-center gap-1 rounded-lg border border-slate-300 bg-white px-2 text-[10px] font-semibold text-slate-600 transition hover:border-sky-300 hover:text-sky-700 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Next
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </section>
    </Modal>
  )
}
