const ROOM_SETPOINTS_ENDPOINT =
  import.meta.env.VITE_API_ROOM_SETPOINTS_ENDPOINT || '/api/room_setpoints'
const SAVE_ROOM_SETPOINTS_ENDPOINT =
  import.meta.env.VITE_API_SAVE_ROOM_SETPOINTS_ENDPOINT || '/api/save/room_setpoints'
const SAVE_ROOMS_ENDPOINT =
  import.meta.env.VITE_API_SAVE_ROOMS_ENDPOINT || '/api/save-rooms'

function getServerMessage(payload) {
  if (!payload || typeof payload !== 'object') return ''
  if (typeof payload.message === 'string') return payload.message
  if (typeof payload.error === 'string') return payload.error
  return ''
}

function toFiniteNumber(value) {
  if (typeof value !== 'number' && (typeof value !== 'string' || value.trim() === '')) {
    return Number.NaN
  }
  return Number(value)
}

export async function fetchRoomSetpoints(token, { signal } = {}) {
  if (!token) throw new Error('A login token is required to fetch room setpoints.')

  let response
  try {
    response = await fetch(ROOM_SETPOINTS_ENDPOINT, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
      signal,
    })
  } catch (error) {
    if (error?.name === 'AbortError') throw error
    throw new Error('Unable to reach the room setpoints service. Check the backend connection.')
  }

  const contentType = response.headers.get('content-type') ?? ''
  if (!contentType.includes('application/json') && !contentType.includes('+json')) {
    throw new Error(`Room setpoints service returned a non-JSON response (HTTP ${response.status}).`)
  }

  let payload
  try {
    payload = await response.json()
  } catch {
    throw new Error('Room setpoints service returned invalid JSON.')
  }

  if (!response.ok) {
    throw new Error(
      getServerMessage(payload) || `Unable to load room setpoints (HTTP ${response.status}).`,
    )
  }
  if (payload?.success !== true || !Array.isArray(payload.data)) {
    throw new Error(
      getServerMessage(payload) || 'Room setpoints response must contain success:true and a data array.',
    )
  }

  const seenMacs = new Set()
  return payload.data.map((configuration, configurationIndex) => {
    if (
      !configuration ||
      typeof configuration.mac !== 'string' ||
      !configuration.mac.trim() ||
      !Array.isArray(configuration.rooms)
    ) {
      throw new Error(
        `Room setpoints item ${configurationIndex + 1} must include a MAC address and rooms array.`,
      )
    }

    const mac = configuration.mac.trim()
    if (seenMacs.has(mac)) {
      throw new Error(`Room setpoints response contains duplicate MAC address ${mac}.`)
    }
    seenMacs.add(mac)

    const seenRooms = new Set()
    const rooms = configuration.rooms.map((room, roomIndex) => {
      if (
        !room ||
        typeof room.room !== 'string' ||
        !room.room.trim() ||
        !Array.isArray(room.coils) ||
        typeof room.setpoint_group !== 'string' ||
        !room.setpoint_group.trim()
      ) {
        throw new Error(
          `Room setpoints item ${configurationIndex + 1}, room ${roomIndex + 1} is invalid.`,
        )
      }

      const roomId = room.room.trim().toLowerCase()
      if (seenRooms.has(roomId)) {
        throw new Error(`Room setpoints response contains duplicate room ${roomId} for ${mac}.`)
      }
      seenRooms.add(roomId)

      const seenCoils = new Set()
      const coils = room.coils.map((coil, coilIndex) => {
        const coilNo = toFiniteNumber(coil?.coil_no)
        const min = toFiniteNumber(coil?.min_temp)
        const max = toFiniteNumber(coil?.max_temp)
        const defrostMin = toFiniteNumber(coil?.defrost_min)
        const defrostMax = toFiniteNumber(coil?.defrost_max)
        if (
          !Number.isInteger(coilNo) ||
          !Number.isFinite(min) ||
          !Number.isFinite(max) ||
          !Number.isFinite(defrostMin) ||
          !Number.isFinite(defrostMax) ||
          seenCoils.has(coilNo)
        ) {
          throw new Error(
            `Room setpoints item ${configurationIndex + 1}, room ${roomId}, coil ${coilIndex + 1} is invalid.`,
          )
        }
        seenCoils.add(coilNo)

        return {
          coilNo,
          min,
          max,
          defrostMin,
          defrostMax,
          deviceId: String(coil.dev_id ?? coil.device ?? '').trim(),
          pointId: String(coil.point_id ?? coil.point ?? '').trim(),
          xwebUrl: typeof coil.xweb_url === 'string' ? coil.xweb_url.trim() : '',
        }
      })

      return {
        roomId,
        fullName: typeof room.fullName === 'string' ? room.fullName : room.room.trim(),
        zone: typeof room.group === 'string' ? room.group : '',
        setpointGroup: room.setpoint_group.trim(),
        coils,
      }
    })

    return { mac, rooms, source: configuration }
  })
}

export async function saveRooms(token, settings) {
  if (!token) throw new Error('A login token is required to save rooms.')
  if (!Array.isArray(settings)) {
    throw new Error('Room settings must be an array of MAC groups.')
  }

  let response
  try {
    response = await fetch(SAVE_ROOMS_ENDPOINT, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(settings),
    })
  } catch {
    throw new Error('Unable to reach the room service. Check the backend connection.')
  }

  if (response.status === 204) return

  const contentType = response.headers.get('content-type') ?? ''
  const isJson = contentType.includes('application/json') || contentType.includes('+json')
  let payload

  if (isJson) {
    try {
      payload = await response.json()
    } catch {
      throw new Error('Room service returned invalid JSON.')
    }
  }

  if (
    !response.ok ||
    payload?.success === false ||
    payload?.status === false ||
    payload?.status === 'error'
  ) {
    throw new Error(
      getServerMessage(payload) || `Unable to save rooms (HTTP ${response.status}).`,
    )
  }
}

export async function saveRoomSetpoints(token, setpoints) {
  if (!token) throw new Error('A login token is required to save room setpoints.')

  let response
  try {
    response = await fetch(SAVE_ROOM_SETPOINTS_ENDPOINT, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(setpoints),
    })
  } catch {
    throw new Error('Unable to reach the room setpoints service. Check the backend connection.')
  }

  const contentType = response.headers.get('content-type') ?? ''
  if (response.status === 204) return
  if (!contentType.includes('application/json') && !contentType.includes('+json')) {
    throw new Error(`Room setpoints service returned a non-JSON response (HTTP ${response.status}).`)
  }

  let payload
  try {
    payload = await response.json()
  } catch {
    throw new Error('Room setpoints service returned invalid JSON.')
  }

  if (!response.ok || (payload?.success !== true && payload?.status !== 'ok')) {
    throw new Error(
      getServerMessage(payload) || `Unable to save room setpoints (HTTP ${response.status}).`,
    )
  }
}
