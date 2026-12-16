const AUTH_ENDPOINT = import.meta.env.VITE_API_USERS_AUTH_ENDPOINT || '/api/users/auth'
const USERS_ENDPOINT = import.meta.env.VITE_API_USERS_ENDPOINT || '/api/users'

export function getTokenExpiration(token) {
  const payloadSegment = token?.split('.')[1]
  if (!payloadSegment) return null

  try {
    const base64 = payloadSegment.replace(/-/g, '+').replace(/_/g, '/')
    const payload = JSON.parse(atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '=')))
    return typeof payload.exp === 'number' && Number.isFinite(payload.exp)
      ? payload.exp
      : null
  } catch {
    return null
  }
}

function getServerMessage(payload) {
  if (!payload || typeof payload !== 'object') return ''
  if (typeof payload.message === 'string') return payload.message
  if (typeof payload.error === 'string') return payload.error
  return ''
}

async function readJsonResponse(response, serviceName) {
  const contentType = response.headers.get('content-type') ?? ''
  if (!contentType.includes('application/json') && !contentType.includes('+json')) {
    throw new Error(`${serviceName} returned a non-JSON response (HTTP ${response.status}).`)
  }

  try {
    return await response.json()
  } catch {
    throw new Error(`${serviceName} returned invalid JSON.`)
  }
}

async function readApiResponse(response, serviceName) {
  if (response.status === 204) return null
  const text = await response.text()
  if (!text.trim()) return null
  const contentType = response.headers.get('content-type') ?? ''
  if (!contentType.includes('application/json') && !contentType.includes('+json')) {
    if (!response.ok) return null
    throw new Error(`${serviceName} returned a non-JSON response (HTTP ${response.status}).`)
  }

  try {
    return JSON.parse(text)
  } catch {
    if (!response.ok) return null
    throw new Error(`${serviceName} returned invalid JSON.`)
  }
}

function getUsersApiError(response, payload, action) {
  const serverMessage = getServerMessage(payload)
  if (response.status === 401) {
    return new Error(
      serverMessage
        ? `Authentication required: ${serverMessage}`
        : 'Authentication is required to manage users.',
    )
  }
  if (response.status === 403) {
    return new Error(
      serverMessage
        ? `Insufficient permission: ${serverMessage}`
        : 'You do not have permission to manage users.',
    )
  }
  return new Error(serverMessage || `${action} failed (HTTP ${response.status}).`)
}

async function requestUsersApi(token, { method, body, username, endpointOverride, action }) {
  if (!token) throw new Error('A login token is required to manage users.')

  let endpoint = endpointOverride ?? USERS_ENDPOINT
  if (method === 'DELETE') {
    endpoint = `${USERS_ENDPOINT}?username=${encodeURIComponent(username)}`
  }

  let response
  try {
    response = await fetch(endpoint, {
      method,
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    })
  } catch {
    throw new Error('Unable to reach the users service. Check the backend connection.')
  }

  const payload = await readApiResponse(response, 'Users service')
  if (!response.ok) {
    throw getUsersApiError(response, payload, action ?? `${method} /api/users`)
  }
  return {
    payload,
    message: getServerMessage(payload),
  }
}

export async function authenticate({ username, password }) {
  let response
  try {
    response = await fetch(AUTH_ENDPOINT, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ username, password }),
    })
  } catch {
    throw new Error('Unable to reach the login service. Check the backend connection.')
  }

  const payload = await readJsonResponse(response, 'Login service')
  if (!response.ok) {
    throw new Error(
      getServerMessage(payload) ||
        (response.status === 401
          ? 'Username or password is incorrect.'
          : `Login failed with status ${response.status}.`),
    )
  }

  if (typeof payload?.token !== 'string' || !payload.token.trim()) {
    throw new Error('Login response must include a token.')
  }

  return payload.token.trim()
}

export async function fetchUsers(token, { signal } = {}) {
  if (!token) throw new Error('A login token is required to fetch users.')

  let response
  try {
    response = await fetch(USERS_ENDPOINT, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
      signal,
    })
  } catch (error) {
    if (error?.name === 'AbortError') throw error
    throw new Error('Unable to reach the users service. Check the backend connection.')
  }

  const payload = await readApiResponse(response, 'Users service')
  if (!response.ok) {
    throw getUsersApiError(response, payload, 'Loading users')
  }
  if (!Array.isArray(payload?.available_rooms) || !Array.isArray(payload.data)) {
    throw new Error(
      getServerMessage(payload) ||
        'Users response must contain available_rooms and data arrays.',
    )
  }

  const availableRooms = payload.available_rooms.map((configuration, index) => {
    if (
      !configuration ||
      typeof configuration.mac !== 'string' ||
      !configuration.mac.trim() ||
      !Array.isArray(configuration.rooms)
    ) {
      throw new Error(`Available rooms item ${index + 1} must include a MAC and rooms array.`)
    }

    return {
      mac: configuration.mac.trim(),
      rooms: configuration.rooms.map((room, roomIndex) => {
        if (!room || typeof room.room !== 'string' || !room.room.trim()) {
          throw new Error(
            `Available rooms item ${index + 1}, room ${roomIndex + 1} must include a room id.`,
          )
        }
        return {
          room: room.room.trim(),
          fullName: typeof room.fullName === 'string' ? room.fullName : room.room.trim(),
          group: typeof room.group === 'string' ? room.group : '',
        }
      }),
    }
  })

  const users = payload.data.map((user, index) => {
    if (
      !user ||
      typeof user !== 'object' ||
      typeof user.username !== 'string' ||
      !user.username.trim()
    ) {
      throw new Error(`Users response item ${index + 1} must include a username.`)
    }
    if (user.rooms_detail != null && !Array.isArray(user.rooms_detail)) {
      throw new Error(`Users response item ${index + 1} rooms_detail must be an array.`)
    }

    return {
      id: String(user._id ?? user.username),
      username: user.username,
      name: typeof user.name === 'string' ? user.name : '',
      level: typeof user.level === 'string' && user.level.trim() ? user.level : 'User',
      isActive: user.is_active === true || user.is_active === 1 || user.is_active === 'true',
      exportLimit: user.export_limit == null ? '' : String(user.export_limit),
      exportInterval: user.export_interval == null ? '' : String(user.export_interval),
      roomPermission: user.room_permission ?? {},
      roomsDetail: (user.rooms_detail ?? []).map((room, roomIndex) => {
        if (
          !room ||
          typeof room.mac !== 'string' ||
          typeof room.room !== 'string'
        ) {
          throw new Error(
            `Users response item ${index + 1}, rooms_detail item ${roomIndex + 1} is invalid.`,
          )
        }
        return {
          mac: room.mac.trim(),
          room: room.room.trim(),
          fullName: typeof room.fullName === 'string' ? room.fullName : room.room.trim(),
          group: typeof room.group === 'string' ? room.group : '',
          allowed: room.allowed === true || room.allowed === 1 || room.allowed === 'true',
        }
      }),
    }
  })

  return { users, availableRooms }
}

export async function createUser(token, user) {
  const { message } = await requestUsersApi(token, { method: 'POST', body: user })
  return message || 'User created successfully.'
}

export async function updateUser(token, user) {
  const { message } = await requestUsersApi(token, { method: 'PUT', body: user })
  return message || 'User updated successfully.'
}

export async function changeOwnPassword(token, { currentPassword, newPassword }) {
  if (!currentPassword || !newPassword) {
    throw new Error('Current password and new password are required.')
  }

  const endpoint = `${USERS_ENDPOINT.replace(/\/+$/, '')}/password`
  const { message } = await requestUsersApi(token, {
    method: 'POST',
    body: { currentPassword, newPassword },
    endpointOverride: endpoint,
    action: 'Changing password',
  })
  return message || 'Password changed successfully.'
}

export async function deleteUser(token, username) {
  if (typeof username !== 'string' || !username.trim()) {
    throw new Error('A username is required to delete a user.')
  }
  const { message } = await requestUsersApi(token, {
    method: 'DELETE',
    username: username.trim(),
  })
  return message || 'User deleted successfully.'
}
