const DATA_UPDATE_ENDPOINT = import.meta.env.VITE_API_DATA_UPDATE_ENDPOINT || '/api/data/update'

const INTERVAL_MINUTES = {
  '5min': 5,
  '10min': 10,
  '15min': 15,
  '30min': 30,
  '1hr': 60,
  '1hour': 60,
  '2hr': 120,
  '2 hr': 120,
  '2hour': 120,
}

export function getIntervalBounds(timestamp, exportInterval) {
  const minutes = INTERVAL_MINUTES[String(exportInterval ?? '').trim().toLowerCase()]
  if (!minutes) return {}

  const intervalMs = minutes * 60_000
  const timestampMs = Date.parse(timestamp)
  if (!Number.isFinite(timestampMs)) return {}

  const bucketStart = Math.floor(timestampMs / intervalMs) * intervalMs
  return {
    bucket_from: new Date(bucketStart).toISOString(),
    bucket_to: new Date(bucketStart + intervalMs).toISOString(),
  }
}

function getServerMessage(payload) {
  if (!payload || typeof payload !== 'object') return ''
  if (typeof payload.message === 'string') return payload.message
  if (typeof payload.error === 'string') return payload.error
  return ''
}

export async function updateChartData(token, payload) {
  if (!token) throw new Error('A login token is required to update chart data.')
  if (
    !payload ||
    typeof payload.mac !== 'string' ||
    !payload.mac.trim() ||
    typeof payload.room !== 'string' ||
    !payload.room.trim() ||
    !Array.isArray(payload.edits) ||
    payload.edits.length === 0
  ) {
    throw new Error('Chart update must include a MAC, room, and at least one edit.')
  }

  let response
  try {
    response = await fetch(DATA_UPDATE_ENDPOINT, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    })
  } catch (error) {
    if (error?.name === 'AbortError') throw error
    throw new Error('Unable to reach the chart data update service. Check the backend connection.')
  }

  if (response.status === 204) return

  const contentType = response.headers.get('content-type') ?? ''
  if (!contentType.includes('application/json') && !contentType.includes('+json')) {
    throw new Error(`Chart update service returned a non-JSON response (HTTP ${response.status}).`)
  }

  let result
  try {
    result = await response.json()
  } catch {
    throw new Error('Chart update service returned invalid JSON.')
  }

  if (!response.ok || (result?.success !== true && result?.status !== 'ok')) {
    throw new Error(
      getServerMessage(result) || `Unable to update chart data (HTTP ${response.status}).`,
    )
  }
}
