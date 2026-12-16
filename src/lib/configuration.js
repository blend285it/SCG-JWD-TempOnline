const CONFIGURATION_ENDPOINT =
  import.meta.env.VITE_API_ALL_CONFIGURATION_ENDPOINT || '/api/all_configuration'

function getServerMessage(payload) {
  if (!payload || typeof payload !== 'object') return ''
  if (typeof payload.message === 'string') return payload.message
  if (typeof payload.error === 'string') return payload.error
  return ''
}

export async function fetchConfigurations(token, { signal } = {}) {
  if (!token) throw new Error('A login token is required to fetch configurations.')

  let response
  try {
    response = await fetch(CONFIGURATION_ENDPOINT, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
      signal,
    })
  } catch (error) {
    if (error?.name === 'AbortError') throw error
    throw new Error('Unable to reach the configuration service. Check the backend connection.')
  }

  const contentType = response.headers.get('content-type') ?? ''
  if (!contentType.includes('application/json') && !contentType.includes('+json')) {
    throw new Error(`Configuration service returned a non-JSON response (HTTP ${response.status}).`)
  }

  let payload
  try {
    payload = await response.json()
  } catch {
    throw new Error('Configuration service returned invalid JSON.')
  }

  if (!response.ok) {
    throw new Error(
      getServerMessage(payload) || `Unable to load configurations (HTTP ${response.status}).`,
    )
  }
  if (payload?.status !== 'ok' || !Array.isArray(payload.data)) {
    throw new Error(
      getServerMessage(payload) || 'Configuration response must contain status:"ok" and a data array.',
    )
  }

  const seenMacs = new Set()
  return payload.data.map((configuration, index) => {
    if (
      !configuration ||
      typeof configuration !== 'object' ||
      typeof configuration.mac !== 'string' ||
      !configuration.mac.trim() ||
      typeof configuration.host !== 'string' ||
      !configuration.host.trim()
    ) {
      throw new Error(`Configuration item ${index + 1} must include a MAC address and host.`)
    }

    const mac = configuration.mac.trim()
    if (seenMacs.has(mac)) {
      throw new Error(`Configuration response contains duplicate MAC address ${mac}.`)
    }
    seenMacs.add(mac)

    return { mac, host: configuration.host.trim() }
  })
}
