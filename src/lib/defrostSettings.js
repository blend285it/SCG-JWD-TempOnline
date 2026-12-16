const DEFROST_SETTINGS_ENDPOINT =
  import.meta.env.VITE_API_DEFROST_SETTINGS_ENDPOINT || '/api/defrost-settings'
const SAVE_DEFROST_SETTINGS_ENDPOINT =
  import.meta.env.VITE_API_SAVE_DEFROST_SETTINGS_ENDPOINT || '/api/save-defrost-settings'

function getServerMessage(payload) {
  if (!payload || typeof payload !== 'object') return ''
  if (typeof payload.message === 'string') return payload.message
  if (typeof payload.error === 'string') return payload.error
  return ''
}

export async function fetchDefrostSettings(token, { signal } = {}) {
  if (!token) throw new Error('A login token is required to fetch defrost settings.')

  let response
  try {
    response = await fetch(DEFROST_SETTINGS_ENDPOINT, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
      signal,
    })
  } catch (error) {
    if (error?.name === 'AbortError') throw error
    throw new Error('Unable to reach the defrost settings service. Check the backend connection.')
  }

  const contentType = response.headers.get('content-type') ?? ''
  if (!contentType.includes('application/json') && !contentType.includes('+json')) {
    throw new Error(
      `Defrost settings service returned a non-JSON response (HTTP ${response.status}).`,
    )
  }

  let payload
  try {
    payload = await response.json()
  } catch {
    throw new Error('Defrost settings service returned invalid JSON.')
  }

  if (!response.ok || payload?.success !== true || !Array.isArray(payload.data)) {
    throw new Error(
      getServerMessage(payload) || `Unable to load defrost settings (HTTP ${response.status}).`,
    )
  }

  return payload.data
}

export async function saveDefrostSettings(token, settings) {
  if (!token) throw new Error('A login token is required to save defrost settings.')
  if (
    !settings ||
    typeof settings.mac !== 'string' ||
    !settings.mac.trim() ||
    typeof settings.room !== 'string' ||
    !settings.room.trim() ||
    !Array.isArray(settings.coils)
  ) {
    throw new Error('Defrost settings must include a MAC, room, and coils array.')
  }

  let response
  try {
    response = await fetch(SAVE_DEFROST_SETTINGS_ENDPOINT, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(settings),
    })
  } catch (error) {
    if (error?.name === 'AbortError') throw error
    throw new Error('Unable to reach the defrost settings service. Check the backend connection.')
  }

  if (response.status === 204) return

  const contentType = response.headers.get('content-type') ?? ''
  if (!contentType.includes('application/json') && !contentType.includes('+json')) {
    throw new Error(
      `Defrost settings service returned a non-JSON response (HTTP ${response.status}).`,
    )
  }

  let payload
  try {
    payload = await response.json()
  } catch {
    throw new Error('Defrost settings service returned invalid JSON.')
  }

  if (!response.ok || payload?.success !== true) {
    throw new Error(
      getServerMessage(payload) || `Unable to save defrost settings (HTTP ${response.status}).`,
    )
  }
}
