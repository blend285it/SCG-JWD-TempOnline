const SYSTEM_LOGS_ENDPOINT =
  import.meta.env.VITE_API_SYSTEM_LOGS_ENDPOINT || '/api/systemlogs'
const EDITTEMP_LOGS_ENDPOINT =
  import.meta.env.VITE_API_EDITTEMP_LOGS_ENDPOINT || '/api/editTempLogs'

function getServerMessage(payload) {
  if (!payload || typeof payload !== 'object') return ''
  if (typeof payload.message === 'string') return payload.message
  if (typeof payload.error === 'string') return payload.error
  return ''
}

function firstValue(record, keys) {
  for (const key of keys) {
    if (record[key] !== undefined && record[key] !== null && record[key] !== '') {
      return record[key]
    }
  }
  return ''
}

function formatDetails(value) {
  if (typeof value === 'string') return value
  if (value && typeof value === 'object') {
    try {
      return JSON.stringify(value)
    } catch {
      return ''
    }
  }
  return value == null ? '' : String(value)
}

function formatAuditTimestamp(value) {
  if (!value) return ''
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

function getLogSource(payload, extraKeys = []) {
  const keys = [
    'data',
    'logs',
    ...extraKeys,
  ]
  for (const key of keys) {
    const value = payload?.[key]
    if (Array.isArray(value)) return value
    if (key === 'data' && Array.isArray(value?.logs)) return value.logs
    if (key === 'data' && Array.isArray(value?.audit_logs)) return value.audit_logs
  }
  return Array.isArray(payload) ? payload : []
}

function normalizeRecord(record, index, audit = false) {
  const item =
    record && typeof record === 'object' && !Array.isArray(record) ? record : {}
  const username = firstValue(item, [
    'username',
    'user',
    'user_name',
    'actor',
    ...(audit ? ['edited_by', 'changed_by'] : []),
  ])
  const category = firstValue(item, [
    'category',
    'event_category',
    'type',
    ...(audit ? ['resource', 'resource_type', 'entity', 'module'] : []),
  ])
  const action = firstValue(item, [
    'action',
    'event',
    'operation',
    'action_type',
    ...(audit ? ['change_type', 'method'] : []),
  ])
  const status = firstValue(item, ['status', 'result', 'outcome'])
  const details = firstValue(item, [
    'message',
    'details',
    'description',
    'reason',
    'detail',
    ...(audit ? ['change'] : []),
  ])
  const oldValue = audit
    ? firstValue(item, ['old_value', 'before', 'previous_value'])
    : ''
  const newValue = audit
    ? firstValue(item, ['new_value', 'after', 'current_value'])
    : ''
  const auditContext = audit
    ? [
        firstValue(item, ['mac']) ? `MAC ${firstValue(item, ['mac'])}` : '',
        firstValue(item, ['room']) ? `Room ${firstValue(item, ['room'])}` : '',
        firstValue(item, ['coil_no']) !== ''
          ? `Coil ${firstValue(item, ['coil_no'])}`
          : '',
      ].filter(Boolean)
    : []
  const auditValues =
    oldValue !== '' || newValue !== ''
      ? `${oldValue === '' ? '—' : oldValue} → ${newValue === '' ? '—' : newValue} °C`
      : ''
  const auditReason = firstValue(item, ['reason'])
  const auditReadingTime = firstValue(item, ['timestamp'])
  const auditDetails = [
    auditContext.join(' · '),
    auditValues,
    auditReason ? `Reason: ${auditReason}` : '',
    auditReadingTime ? `Reading: ${formatAuditTimestamp(auditReadingTime)}` : '',
  ]
    .filter(Boolean)
    .join(' · ')

  return {
    id:
      firstValue(item, [
        '_id',
        'id',
        'log_id',
        'event_id',
        ...(audit ? ['audit_id'] : []),
      ]) ||
      `${firstValue(item, ['timestamp', 'created_at', 'createdAt', 'time'])}-${index}`,
    timestamp: audit
      ? firstValue(item, ['edited_at_text', 'edited_at', 'updated_at', 'created_at', 'timestamp'])
      : firstValue(item, ['timestamp', 'created_at', 'createdAt', 'time']),
    username: String(username),
    category: String(category || (audit ? 'DATA' : '')),
    action: String(action || (audit ? 'DATA_UPDATE' : '')),
    status: String(status || (audit ? 'SUCCESS' : '')),
    details: audit ? formatDetails(details) || auditDetails : formatDetails(details),
    ipAddress: String(firstValue(item, ['ip', 'ip_address', 'remote_address'])),
    mac: audit ? String(firstValue(item, ['mac'])) : '',
    room: audit ? String(firstValue(item, ['room'])) : '',
    coilNo: audit ? String(firstValue(item, ['coil_no'])) : '',
    oldValue: audit ? oldValue : '',
    newValue: audit ? newValue : '',
    readingTimestamp: audit ? auditReadingTime : '',
  }
}

export function normalizeSystemLogs(payload) {
  return getLogSource(payload).map((record, index) =>
    normalizeRecord(record, index, false),
  )
}

export function normalizeAuditLogs(payload) {
  return getLogSource(payload, ['audit_logs']).map((record, index) =>
    normalizeRecord(record, index, true),
  )
}

async function fetchLogs(
  token,
  endpoint,
  serviceName,
  {
    page = 1,
    limit = 50,
    category,
    status,
    username,
    from,
    to,
    signal,
  } = {},
) {
  if (!token) throw new Error(`A login token is required to load ${serviceName}.`)

  const params = new URLSearchParams({
    page: String(page),
    limit: String(limit),
  })
  if (category) params.set('category', category)
  if (status) params.set('status', status)
  if (username) params.set('username', username)
  if (from) params.set('from', from)
  if (to) params.set('to', to)

  let response
  try {
    response = await fetch(`${endpoint}?${params.toString()}`, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
      signal,
    })
  } catch (error) {
    if (error?.name === 'AbortError') throw error
    throw new Error(`Unable to reach the ${serviceName}. Check the backend connection.`)
  }

  const contentType = response.headers.get('content-type') ?? ''
  if (!contentType.includes('application/json') && !contentType.includes('+json')) {
    throw new Error(`${serviceName} returned a non-JSON response (HTTP ${response.status}).`)
  }

  let payload
  try {
    payload = await response.json()
  } catch {
    throw new Error(`${serviceName} returned invalid JSON.`)
  }

  const successful =
    Array.isArray(payload) ||
    payload?.success === true ||
    payload?.status === 'ok' ||
    payload?.status === 'success'
  if (!response.ok || !successful) {
    throw new Error(
      getServerMessage(payload) || `Unable to load ${serviceName} (HTTP ${response.status}).`,
    )
  }

  return payload
}

export async function fetchSystemLogs(
  token,
  {
    page = 1,
    limit = 50,
    category,
    status,
    username,
    from,
    to,
    signal,
  } = {},
) {
  const payload = await fetchLogs(token, SYSTEM_LOGS_ENDPOINT, 'system logs service', {
    page,
    limit,
    category,
    status,
    username,
    from,
    to,
    signal,
  })
  return normalizeSystemLogs(payload)
}

export async function fetchAuditLogs(
  token,
  {
    page = 1,
    limit = 50,
    username,
    from,
    to,
    signal,
  } = {},
) {
  const payload = await fetchLogs(token, EDITTEMP_LOGS_ENDPOINT, 'audit logs service', {
    page,
    limit,
    username,
    from,
    to,
    signal,
  })
  return {
    logs: normalizeAuditLogs(payload),
    pagination: {
      page: Number(payload?.page) || page,
      limit: Number(payload?.limit) || limit,
      total: Number(payload?.total) || 0,
      totalPages: Number(payload?.totalPages) || 0,
      count: Number(payload?.count) || 0,
      from: Number(payload?.from) || 0,
      to: Number(payload?.to) || 0,
      hasNextPage: payload?.hasNextPage === true,
      hasPrevPage: payload?.hasPrevPage === true,
      nextPage: Number(payload?.nextPage) || null,
      prevPage: Number(payload?.prevPage) || null,
    },
  }
}
