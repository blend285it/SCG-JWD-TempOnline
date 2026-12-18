const DATA_ENDPOINT = import.meta.env.VITE_API_DATA_ENDPOINT || '/api/data'

const COIL_COLORS = ['#2563EB', '#1E293B', '#10B981', '#F59E0B', '#8B5CF6', '#EC4899', '#06B6D4', '#84CC16']

function getCoilMetadata(coil) {
  const knownNames = {
    1: 'Room Temp.1',
    2: 'Room Temp.2',
    3: 'Room Temp.3',
  }
  return {
    id: `s${coil.coilNo}`,
    name: coil.name || knownNames[coil.coilNo] || `Sensor ${coil.coilNo}`,
    color: COIL_COLORS[(coil.coilNo - 1) % COIL_COLORS.length],
  }
}

function getServerMessage(payload) {
  if (!payload || typeof payload !== 'object') return ''
  if (typeof payload.message === 'string') return payload.message
  if (typeof payload.error === 'string') return payload.error
  return ''
}

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function normalizeId(value) {
  if (typeof value === 'string' || typeof value === 'number') return String(value)
  if (isRecord(value)) return String(value.$oid ?? value.oid ?? '')
  return ''
}

function normalizeRoomId(value) {
  const roomId = String(value).trim().toLowerCase().replace(/[^a-z0-9]/g, '')
  return roomId.startsWith('room') ? roomId : `room${roomId}`
}

function normalizeRecord(record, recordIndex, requestedMac) {
  if (!isRecord(record)) {
    throw new Error(`/api/data item ${recordIndex + 1} must be an object.`)
  }

  const timestamp = Date.parse(record?.timestamp)
  if (!Number.isFinite(timestamp)) {
    throw new Error(`/api/data item ${recordIndex + 1} must include a valid timestamp.`)
  }
  const roomPayload = record.room ?? record.rooms
  const rooms = Array.isArray(roomPayload)
    ? roomPayload.map((room, roomIndex) => [String(roomIndex), room])
    : isRecord(roomPayload)
      ? Object.entries(roomPayload)
      : null
  if (!rooms) {
    throw new Error(`/api/data item ${recordIndex + 1} must include a room object or room array.`)
  }

  const normalizedByRoom = new Map()
  rooms.forEach(([roomKey, room]) => {
    if (!isRecord(room)) {
      throw new Error(`/api/data item ${recordIndex + 1} room ${roomKey} must be an object.`)
    }

    const rawCoils = room.coils ?? room.Coils
    const coilEntries = Array.isArray(rawCoils)
      ? rawCoils.map((coil, coilIndex) => [String(coilIndex), coil])
      : isRecord(rawCoils)
        ? Object.entries(rawCoils)
        : null
    if (!coilEntries) {
      throw new Error(`/api/data item ${recordIndex + 1} room ${roomKey} must include a coils array or object.`)
    }

    const seenCoils = new Set()
    const coils = []
    coilEntries.forEach(([coilKey, coil]) => {
      if (!isRecord(coil)) return
      const rawCoilNo = coil.coil_no ?? coil.coilNo ?? coil.coil ?? coil.index ?? coilKey
      const coilNo =
        typeof rawCoilNo === 'number' ||
          (typeof rawCoilNo === 'string' && rawCoilNo.trim() !== '')
          ? Number(rawCoilNo)
          : Number.NaN
      const rawValue = coil.value ?? coil.temp ?? coil.temperature
      const value =
        typeof rawValue === 'number' ||
          (typeof rawValue === 'string' && rawValue.trim() !== '')
          ? Number(rawValue)
          : Number.NaN
      if (!Number.isInteger(coilNo) || seenCoils.has(coilNo) || !Number.isFinite(value)) return
      seenCoils.add(coilNo)

      coils.push({
        coilNo,
        id: normalizeId(coil._id ?? coil.id),
        name: typeof coil.name === 'string' && coil.name.trim()
          ? coil.name.trim()
          : `Coil ${coilNo}`,
        value,
        unit: typeof coil.unit === 'string' ? coil.unit : '',
        devId: String(
          coil.dev_id ??
          coil.device_id ??
          coil.device ??
          coil.deviceId ??
          room.dev_id ??
          '',
        ).trim(),
        edited: coil.edited === true,
        editedBy: typeof coil.edited_by === 'string' ? coil.edited_by : '',
        editedAt: typeof coil.edited_at === 'string' ? coil.edited_at : '',
      })
    })

    if (coils.length === 0) return
    const rawRoomId =
      room.room ?? room.room_id ?? room.roomId ?? room.roomID ?? room.id
    const roomIdValue =
      typeof rawRoomId === 'string' || typeof rawRoomId === 'number'
        ? String(rawRoomId).trim()
        : ''
    const roomId = normalizeRoomId(roomIdValue || roomKey)
    const existing = normalizedByRoom.get(roomId)
    const mergedCoils = new Map(existing?.coils.map((coil) => [coil.coilNo, coil]) ?? [])
    coils.forEach((coil) => mergedCoils.set(coil.coilNo, coil))
    normalizedByRoom.set(roomId, {
      roomId,
      roomName: typeof room.fullName === 'string' && room.fullName.trim()
        ? room.fullName
        : existing?.roomName ?? '',
      coils: [...mergedCoils.values()],
      timestamp,
      timestampIso: new Date(timestamp).toISOString(),
      recordId: normalizeId(record._id ?? record.id),
      mac: typeof record.mac === 'string' && record.mac.trim()
        ? record.mac.trim()
        : requestedMac,
    })
  })

  return [...normalizedByRoom.values()]
}

export async function fetchTelemetry(token, mac, key, { signal } = {}) {
  if (!token) throw new Error('A login token is required to fetch telemetry.')
  if (!mac) throw new Error('A configuration MAC address is required to fetch telemetry.')
  if (!key) throw new Error('A telemetry range key is required to fetch telemetry.')

  let response
  try {
    response = await fetch(DATA_ENDPOINT, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ mac, key }),
      signal,
    })
  } catch (error) {
    if (error?.name === 'AbortError') throw error
    throw new Error('Unable to reach the telemetry service. Check the backend connection.')
  }

  const contentType = response.headers.get('content-type') ?? ''
  if (!contentType.includes('application/json') && !contentType.includes('+json')) {
    throw new Error(`Telemetry service returned a non-JSON response (HTTP ${response.status}).`)
  }

  let payload
  try {
    payload = await response.json()
  } catch {
    throw new Error('Telemetry service returned invalid JSON.')
  }

  if (!response.ok) {
    throw new Error(
      getServerMessage(payload) || `Unable to load telemetry (HTTP ${response.status}).`,
    )
  }
  if ((payload?.success !== true && payload?.status !== 'ok') || !Array.isArray(payload.data)) {
    throw new Error(
      getServerMessage(payload) || 'Telemetry response must contain a successful status and a data array.',
    )
  }

  return payload.data.flatMap((record, index) => normalizeRecord(record, index, mac))
}

export function buildRoomTelemetry(records, roomId, from, to, mac) {
  const samples = records
    .filter(
      (record) =>
        record.roomId === roomId &&
        (!mac || record.mac === mac) &&
        record.timestamp >= from &&
        record.timestamp <= to,
    )
    .sort((left, right) => left.timestamp - right.timestamp)

  if (samples.length === 0) return null

  const latestCoils = [...samples[samples.length - 1].coils]
    .sort((left, right) => left.coilNo - right.coilNo)
  const coilNumbers = latestCoils.map((coil) => coil.coilNo)
  const completeSamples = samples.filter((sample) =>
    coilNumbers.every((coilNo) => sample.coils.some((coil) => coil.coilNo === coilNo)),
  )

  if (completeSamples.length === 0 || latestCoils.length === 0) return null

  const series = latestCoils.map((coil) => {
    const metadata = getCoilMetadata(coil)
    const pointMetadata = completeSamples.map((sample) => {
      const sampleCoil = sample.coils.find((item) => item.coilNo === coil.coilNo)
      return {
        id: sample.recordId || sampleCoil.id,
        timestamp: sample.timestampIso,
        mac: sample.mac,
        devId: sampleCoil.devId,
        coilNo: sampleCoil.coilNo,
        oldValue: sampleCoil.value,
        edited: sampleCoil.edited,
        editedBy: sampleCoil.editedBy,
        editedAt: sampleCoil.editedAt,
      }
    })
    return {
      id: metadata.id,
      coil: coil.coilNo,
      name: coil.name,
      short: coil.name,
      color: metadata.color,
      unit: coil.unit,
      isSetpoint: /\bset[\s_-]?point\b/i.test(coil.name),
      pointMetadata,
      values: completeSamples.map(
        (sample) => sample.coils.find((item) => item.coilNo === coil.coilNo).value,
      ),
    }
  })
  const times = completeSamples.map((sample) => sample.timestamp)
  const temperatureSeries = series.filter((item) => !item.isSetpoint)
  const values = (temperatureSeries.length > 0 ? temperatureSeries : series)
    .flatMap((item) => item.values)
  const latestIndex = times.length - 1
  const trendIndex = Math.max(
    0,
    times.findIndex((timestamp) => timestamp >= times[latestIndex] - 3_600_000),
  )
  const start = times[0]
  const end = times[latestIndex]

  return {
    times,
    series,
    defrosts: [],
    hasDefrostData: false,
    coilValues: series.map((item) => item.values[latestIndex]),
    trends: series.map((item) => item.values[latestIndex] - item.values[trendIndex]),
    stats: {
      avg: values.reduce((sum, value) => sum + value, 0) / values.length,
      min: Math.min(...values),
      max: Math.max(...values),
    },
    span: Math.max(end - start, 1),
    start,
    end,
    roomName: completeSamples[completeSamples.length - 1].roomName,
  }
}
