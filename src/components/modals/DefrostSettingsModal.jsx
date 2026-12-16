import { useEffect, useState } from 'react'
import { CalendarClock, Loader2, Pencil, Search, X } from 'lucide-react'
import Modal from '../Modal'
import {
  fetchDefrostSettings,
  saveDefrostSettings,
} from '../../lib/defrostSettings'

function createMockSettings(room) {
  const roomId = String(room.roomId).toLowerCase()
  const mockTimes = {
    room1: ['17:14', '17:14', '17:23', '17:23'],
    room10: ['17:19', '17:30', '17:30'],
    room11: ['00:00', '00:00', '00:00', '00:00'],
  }
  const firstTimes = mockTimes[roomId] ?? []
  const maxTemp = roomId === 'room1' ? '15.00' : '5.00'
  const enabled = roomId === 'room1' || roomId === 'room10'

  return room.coils.map((coil, index) => ({
    coilNo: coil.coilNo,
    times: [firstTimes[index] ?? '', '', '', ''],
    duration: '30',
    minTemp: '0.00',
    maxTemp,
    enabled,
  }))
}

function findSavedRoom(room, configurations) {
  const configuration = configurations.find(
    (item) =>
      typeof item?.mac === 'string' &&
      item.mac.trim().toUpperCase() === room.mac.trim().toUpperCase(),
  )
  return (Array.isArray(configuration?.rooms) ? configuration.rooms : []).find(
    (item) => String(item?.room ?? '').trim().toLowerCase() === room.roomId.toLowerCase(),
  )
}

function applySavedRoomSettings(room, savedRoom) {
  const savedCoils = Array.isArray(savedRoom?.coils) ? savedRoom.coils : []

  return createMockSettings(room).map((fallback) => {
    const saved = savedCoils.find(
      (coil) => Number(coil?.coil_no) === Number(fallback.coilNo),
    )
    if (!saved) return fallback

    return {
      coilNo: fallback.coilNo,
      times: Array.from({ length: 4 }, (_, index) => {
        const time = Array.isArray(saved.defrost_times)
          ? saved.defrost_times[index]
          : undefined
        return typeof time === 'string' ? time : ''
      }),
      duration: saved.duration == null ? fallback.duration : String(saved.duration),
      minTemp: saved.min_temp == null ? fallback.minTemp : String(saved.min_temp),
      maxTemp: saved.max_temp == null ? fallback.maxTemp : String(saved.max_temp),
      enabled: typeof saved.enabled === 'boolean' ? saved.enabled : fallback.enabled,
    }
  })
}

export default function DefrostSettingsModal({ open, onClose, rooms, token }) {
  const [settings, setSettings] = useState({})
  const [savingRoomId, setSavingRoomId] = useState(null)
  const [feedback, setFeedback] = useState({})
  const [loading, setLoading] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [loadedRoomCount, setLoadedRoomCount] = useState(0)
  const [roomSearch, setRoomSearch] = useState('')

  const normalizedSearch = roomSearch.trim().toLowerCase()
  const filteredRooms = rooms.filter((room) =>
    String(room.roomId ?? '').toLowerCase().includes(normalizedSearch),
  )

  useEffect(() => {
    if (!open) return undefined

    const controller = new AbortController()
    setSettings(
      Object.fromEntries(rooms.map((room) => [room.id, createMockSettings(room)])),
    )
    setFeedback({})
    setLoadError('')
    setLoadedRoomCount(0)
    setRoomSearch('')

    if (!token) {
      setLoadError('A login token is required to load defrost settings.')
      return () => controller.abort()
    }

    setLoading(true)
    fetchDefrostSettings(token, { signal: controller.signal })
      .then((configurations) => {
        let matchedRooms = 0
        const nextSettings = Object.fromEntries(
          rooms.map((room) => {
            const savedRoom = findSavedRoom(room, configurations)
            if (savedRoom) matchedRooms += 1
            return [
              room.id,
              savedRoom ? applySavedRoomSettings(room, savedRoom) : createMockSettings(room),
            ]
          }),
        )
        setSettings(nextSettings)
        setLoadedRoomCount(matchedRooms)
      })
      .catch((error) => {
        if (error?.name !== 'AbortError') {
          setLoadError(
            error instanceof Error ? error.message : 'Unable to load defrost settings.',
          )
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })

    return () => controller.abort()
  }, [open, rooms, token])

  const updateRow = (roomId, coilNo, update) => {
    setSettings((current) => ({
      ...current,
      [roomId]: (current[roomId] ?? []).map((row) =>
        row.coilNo === coilNo ? { ...row, ...update } : row,
      ),
    }))
    setFeedback((current) => ({ ...current, [roomId]: null }))
  }

  const handleSave = async (room) => {
    const rows = settings[room.id] ?? createMockSettings(room)
    const coils = rows.map((row) => ({
      coil_no: row.coilNo,
      defrost_times: row.times,
      duration: Number(row.duration),
      min_temp: Number(row.minTemp),
      max_temp: Number(row.maxTemp),
      enabled: row.enabled,
    }))

    const hasInvalidValue = rows.some(
      (row, index) =>
        row.duration.trim() === '' ||
        row.minTemp.trim() === '' ||
        row.maxTemp.trim() === '' ||
        !Number.isFinite(coils[index].duration) ||
        coils[index].duration <= 0 ||
        !Number.isFinite(coils[index].min_temp) ||
        !Number.isFinite(coils[index].max_temp) ||
        coils[index].min_temp > coils[index].max_temp,
    )
    if (hasInvalidValue) {
      setFeedback((current) => ({
        ...current,
        [room.id]: {
          type: 'error',
          message: 'Enter a positive duration and valid temperature limits (minimum must not exceed maximum).',
        },
      }))
      return
    }

    setSavingRoomId(room.id)
    setFeedback((current) => ({ ...current, [room.id]: null }))
    try {
      await saveDefrostSettings(token, {
        mac: room.mac,
        room: room.roomId,
        coils,
      })
      setFeedback((current) => ({
        ...current,
        [room.id]: { type: 'success', message: 'Defrost settings saved.' },
      }))
    } catch (error) {
      setFeedback((current) => ({
        ...current,
        [room.id]: {
          type: 'error',
          message: error instanceof Error ? error.message : 'Unable to save defrost settings.',
        },
      }))
    } finally {
      setSavingRoomId(null)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      icon={CalendarClock}
      title="Defrost settings"
      subtitle="Schedule and no-link temperature limits by room and coil"
      size="max-w-7xl"
    >
      {loadError ? (
        <p role="alert" className="mb-4 rounded-lg border border-rose-500/25 bg-rose-500/5 px-3 py-2 text-[10px] text-rose-300">
          {loadError} Showing sample values.
        </p>
      ) : loading ? (
        <p role="status" className="mb-4 flex items-center gap-2 rounded-lg border border-sky-500/20 bg-sky-500/5 px-3 py-2 text-[10px] text-sky-200">
          <Loader2 className="h-3 w-3 animate-spin" />
          Loading saved defrost settings…
        </p>
      ) : loadedRoomCount === 0 ? (
        <p role="status" className="mb-4 rounded-lg border border-amber-500/25 bg-amber-500/5 px-3 py-2 text-[10px] leading-relaxed text-amber-200">
          No saved settings were returned for these rooms. Sample values are shown; clicking Modify sends all displayed Coil settings for that room.
        </p>
      ) : null}

      <div className="mb-4 flex items-center gap-2 rounded-lg border border-scada-border bg-scada-card/50 px-3 py-2">
        <Search className="h-4 w-4 shrink-0 text-sky-300" />
        <input
          type="search"
          value={roomSearch}
          onChange={(event) => setRoomSearch(event.target.value)}
          placeholder="Search room..."
          aria-label="Search room"
          className="min-w-0 flex-1 bg-transparent text-[11px] text-slate-100 outline-none placeholder:text-slate-500"
        />
        {roomSearch && (
          <button
            type="button"
            onClick={() => setRoomSearch('')}
            aria-label="Clear room search"
            className="rounded p-1 text-slate-400 transition hover:bg-scada-border hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {rooms.length === 0 ? (
        <div className="rounded-lg border border-scada-border bg-scada-card/50 px-4 py-8 text-center text-xs text-slate-400">
          No permitted rooms are available.
        </div>
      ) : filteredRooms.length === 0 ? (
        <div className="rounded-lg border border-scada-border bg-scada-card/50 px-4 py-8 text-center text-xs text-slate-400">
          No rooms match "{roomSearch.trim()}".
        </div>
      ) : (
        <div className="space-y-3">
          {filteredRooms.map((room) => {
            const rows = settings[room.id] ?? createMockSettings(room)
            const isSaving = savingRoomId === room.id
            const roomFeedback = feedback[room.id]

            return (
              <section
                key={room.id}
                className="overflow-hidden rounded-xl border border-scada-border bg-scada-card/50"
              >
                <div className="flex items-center justify-between gap-3 border-b border-scada-border px-3 py-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-100">
                    {room.roomId}
                  </h3>
                  <button
                    type="button"
                    disabled={isSaving || savingRoomId !== null}
                    onClick={() => handleSave(room)}
                    className="inline-flex items-center gap-1 rounded-md border border-sky-500/30 bg-sky-500/10 px-2 py-1 text-[10px] font-semibold text-sky-200 hover:bg-sky-500/20 disabled:cursor-wait disabled:opacity-50"
                  >
                    {isSaving ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Pencil className="h-3 w-3" />
                    )}
                    {isSaving ? 'Saving…' : 'Modify'}
                  </button>
                </div>

                {roomFeedback && (
                  <p
                    role={roomFeedback.type === 'error' ? 'alert' : 'status'}
                    className={`px-3 py-2 text-[10px] ${
                      roomFeedback.type === 'error' ? 'text-rose-300' : 'text-emerald-300'
                    }`}
                  >
                    {roomFeedback.message}
                  </p>
                )}

                <div className="overflow-x-auto">
                  <table className="w-full min-w-[1120px] table-fixed text-left">
                    <thead className="bg-scada-bg/70 text-[9px] font-semibold text-slate-300">
                      <tr>
                        <th className="w-12 px-2 py-2">Coil</th>
                        {[1, 2, 3, 4].map((timeIndex) => (
                          <th key={timeIndex} className="w-24 px-1 py-2 text-center">
                            Defrost time {timeIndex}
                          </th>
                        ))}
                        <th className="w-32 px-2 py-2">Duration (min)</th>
                        <th className="w-36 px-2 py-2">Min temp on No-Link (°C)</th>
                        <th className="w-36 px-2 py-2">Max temp on No-Link (°C)</th>
                        <th className="w-16 px-2 py-2 text-center">Enabled</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-scada-border/70">
                      {rows.map((row) => (
                        <tr key={row.coilNo}>
                          <td className="px-2 py-1.5 font-mono text-[10px] text-slate-200">
                            {row.coilNo}
                          </td>
                          {row.times.map((time, timeIndex) => (
                            <td key={timeIndex} className="px-1 py-1">
                              <input
                                type="time"
                                value={time}
                                disabled={isSaving}
                                aria-label={`${room.roomId} Coil ${row.coilNo} defrost time ${timeIndex + 1}`}
                                onChange={(event) =>
                                  updateRow(room.id, row.coilNo, {
                                    times: row.times.map((value, index) =>
                                      index === timeIndex ? event.target.value : value,
                                    ),
                                  })
                                }
                                className="h-7 w-full rounded-md border border-scada-border bg-scada-bg px-1.5 text-[10px] text-slate-100 outline-none focus:border-sky-500 disabled:cursor-default disabled:opacity-80"
                              />
                            </td>
                          ))}
                          <td className="px-2 py-1">
                            <input
                              type="number"
                              min="1"
                              value={row.duration}
                              disabled={isSaving}
                              aria-label={`${room.roomId} Coil ${row.coilNo} defrost duration in minutes`}
                              onChange={(event) =>
                                updateRow(room.id, row.coilNo, { duration: event.target.value })
                              }
                              className="h-7 w-full rounded-md border border-scada-border bg-scada-bg px-2 text-[10px] text-slate-100 outline-none focus:border-sky-500 disabled:cursor-default disabled:opacity-80"
                            />
                          </td>
                          <td className="px-2 py-1">
                            <input
                              type="number"
                              step="0.01"
                              value={row.minTemp}
                              disabled={isSaving}
                              aria-label={`${room.roomId} Coil ${row.coilNo} minimum no-link temperature`}
                              onChange={(event) =>
                                updateRow(room.id, row.coilNo, { minTemp: event.target.value })
                              }
                              className="h-7 w-full rounded-md border border-scada-border bg-scada-bg px-2 text-[10px] text-slate-100 outline-none focus:border-sky-500 disabled:cursor-default disabled:opacity-80"
                            />
                          </td>
                          <td className="px-2 py-1">
                            <input
                              type="number"
                              step="0.01"
                              value={row.maxTemp}
                              disabled={isSaving}
                              aria-label={`${room.roomId} Coil ${row.coilNo} maximum no-link temperature`}
                              onChange={(event) =>
                                updateRow(room.id, row.coilNo, { maxTemp: event.target.value })
                              }
                              className="h-7 w-full rounded-md border border-scada-border bg-scada-bg px-2 text-[10px] text-slate-100 outline-none focus:border-sky-500 disabled:cursor-default disabled:opacity-80"
                            />
                          </td>
                          <td className="px-2 py-1 text-center">
                            <input
                              type="checkbox"
                              checked={row.enabled}
                              disabled={isSaving}
                              aria-label={`${room.roomId} Coil ${row.coilNo} defrost enabled`}
                              onChange={(event) =>
                                updateRow(room.id, row.coilNo, { enabled: event.target.checked })
                              }
                              className="h-4 w-4 accent-sky-500 disabled:cursor-default"
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )
          })}
        </div>
      )}
    </Modal>
  )
}
