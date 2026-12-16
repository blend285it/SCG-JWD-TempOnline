import { useEffect, useState } from 'react'
import { Pencil, RotateCcw, Save, Search, SlidersHorizontal, X } from 'lucide-react'
import Modal from '../Modal'

function getRoomKey(room) {
  return room.id ?? room.roomId
}

function copySetpoints(setpoints) {
  return Object.fromEntries(
    Object.entries(setpoints).map(([roomId, roomSetpoints]) => [
      roomId,
      {
        ...roomSetpoints,
        groups: Object.fromEntries(
          Object.entries(roomSetpoints.groups).map(([group, limits]) => [
            group,
            Object.fromEntries(
              Object.entries(limits).map(([coil, range]) => [coil, { ...range }]),
            ),
          ]),
        ),
      },
    ]),
  )
}

function createRoomSetpoints(room) {
  return {
    activeGroup: room.setpointGroup,
    fullName: room.fullName,
    zone: room.zone,
    groups: {
      [room.setpointGroup]: Object.fromEntries(
        room.coils.map((coil) => [
          coil.coilNo,
          {
            min: coil.min,
            max: coil.max,
            defrostMin: coil.defrostMin,
            defrostMax: coil.defrostMax,
          },
        ]),
      ),
    },
  }
}

export default function SetpointModal({
  open,
  onClose,
  rooms,
  loading,
  error,
  onRetry,
  setpoints,
  onSave,
  onSaveRoomName,
  onPersistRoom,
  onPersistCoil,
}) {
  const [draft, setDraft] = useState(() => copySetpoints(setpoints))
  const [editingSetpointRoomKey, setEditingSetpointRoomKey] = useState(null)
  const [editingRoomKey, setEditingRoomKey] = useState(null)
  const [roomNameDraft, setRoomNameDraft] = useState('')
  const [savingRoomKey, setSavingRoomKey] = useState(null)
  const [errors, setErrors] = useState({})
  const [roomNameError, setRoomNameError] = useState('')
  const [savingId, setSavingId] = useState(null)
  const [roomSearch, setRoomSearch] = useState('')

  const normalizedSearch = roomSearch.trim().toLowerCase()
  const filteredRooms = rooms.filter((room) =>
    String(room.roomId ?? '').toLowerCase().includes(normalizedSearch),
  )

  useEffect(() => {
    if (open && editingSetpointRoomKey === null) {
      setDraft(copySetpoints(setpoints))
      setErrors({})
      setRoomSearch('')
    }
  }, [open, setpoints, editingSetpointRoomKey])

  const updateRoom = (room, update) => {
    const roomKey = getRoomKey(room)
    setDraft((previous) => ({
      ...previous,
      [roomKey]: update(previous[roomKey] ?? createRoomSetpoints(room)),
    }))
    setErrors((previous) => ({ ...previous, [roomKey]: '' }))
  }

  const handleLimitChange = (room, group, coil, field, value) => {
    updateRoom(room, (roomSetpoints) => ({
      ...roomSetpoints,
      groups: {
        ...roomSetpoints.groups,
        [group]: {
          ...roomSetpoints.groups[group],
          [coil]: {
            ...roomSetpoints.groups[group][coil],
            [field]: value,
          },
        },
      },
    }))
  }

  const saveRoom = async (room) => {
    const roomId = room.roomId
    const roomKey = getRoomKey(room)
    const roomSetpoints = draft[roomKey] ?? createRoomSetpoints(room)
    const limits =
      roomSetpoints.groups[room.setpointGroup] ?? createRoomSetpoints(room).groups[room.setpointGroup]
    const coils = []

    for (const coil of room.coils) {
      const range = limits[coil.coilNo]
      const min = Number(range?.min)
      const max = Number(range?.max)
      const defrostMin = Number(range?.defrostMin)
      const defrostMax = Number(range?.defrostMax)
      if (
        !range ||
        range.min === '' ||
        range.max === '' ||
        range.defrostMin === '' ||
        range.defrostMax === '' ||
        !Number.isFinite(min) ||
        !Number.isFinite(max) ||
        !Number.isFinite(defrostMin) ||
        !Number.isFinite(defrostMax) ||
        min >= max ||
        defrostMin >= defrostMax
      ) {
        setErrors((previous) => ({
          ...previous,
          [roomKey]: `Coil ${coil.coilNo}: each Min Temp. must be lower than its Max Temp.`,
        }))
        return
      }
      coils.push({
        coil_no: coil.coilNo,
        min_temp: min,
        max_temp: max,
        defrost_min: defrostMin,
        defrost_max: defrostMax,
      })
    }

    const payload = {
      mac: room.mac,
      room: roomId,
      setpoint_group: room.setpointGroup,
      coils,
    }

    setSavingId(`room-${roomKey}`)
    try {
      await onPersistRoom(payload)
      setEditingSetpointRoomKey(null)
      setErrors((previous) => ({ ...previous, [roomKey]: '' }))
    } catch (saveError) {
      setErrors((previous) => ({
        ...previous,
        [roomKey]: saveError instanceof Error ? saveError.message : 'Unable to save room setpoints.',
      }))
    } finally {
      setSavingId(null)
    }
  }

  const saveCoil = async (room, coil) => {
    const roomId = room.roomId
    const roomKey = getRoomKey(room)
    const range = draft[roomKey]?.groups?.[room.setpointGroup]?.[coil.coilNo]
    const min = Number(range?.min)
    const max = Number(range?.max)
    const defrostMin = Number(range?.defrostMin)
    const defrostMax = Number(range?.defrostMax)
    if (
      !range ||
      range.min === '' ||
      range.max === '' ||
      range.defrostMin === '' ||
      range.defrostMax === '' ||
      !Number.isFinite(min) ||
      !Number.isFinite(max) ||
      !Number.isFinite(defrostMin) ||
      !Number.isFinite(defrostMax) ||
      min >= max ||
      defrostMin >= defrostMax
    ) {
      setErrors((previous) => ({
        ...previous,
        [roomKey]: `Coil ${coil.coilNo}: each Min Temp. must be lower than its Max Temp.`,
      }))
      return
    }

    const payload = {
      mac: room.mac,
      room: roomId,
      coil_no: coil.coilNo,
      min_temp: min,
      max_temp: max,
      defrost_min: defrostMin,
      defrost_max: defrostMax,
    }
    setSavingId(`coil-${roomKey}-${coil.coilNo}`)
    try {
      await onPersistCoil(payload)
      setErrors((previous) => ({ ...previous, [roomKey]: '' }))
    } catch (saveError) {
      setErrors((previous) => ({
        ...previous,
        [roomKey]: saveError instanceof Error ? saveError.message : 'Unable to save coil setpoint.',
      }))
    } finally {
      setSavingId(null)
    }
  }

  const saveRoomName = async (room) => {
    const roomKey = getRoomKey(room)
    const nextRoomId = roomNameDraft.trim()
    if (!nextRoomId) {
      setRoomNameError('Room ID cannot be empty.')
      return
    }

    const duplicateRoom = rooms.some(
      (item) =>
        item.mac.trim().toUpperCase() === room.mac.trim().toUpperCase() &&
        getRoomKey(item) !== roomKey &&
        item.roomId.trim().toLowerCase() === nextRoomId.toLowerCase(),
    )
    if (duplicateRoom) {
      setRoomNameError(`Room ID "${nextRoomId}" already exists on this host.`)
      return
    }
    if (nextRoomId.toLowerCase() === room.roomId.toLowerCase()) {
      setEditingRoomKey(null)
      setRoomNameError('')
      return
    }

    setSavingRoomKey(roomKey)
    setRoomNameError('')
    try {
      await onSaveRoomName(room.mac, room.roomId, nextRoomId)
      setEditingRoomKey(null)
      setRoomNameDraft('')
    } catch (saveError) {
      setRoomNameError(
        saveError instanceof Error ? saveError.message : 'Unable to save the room ID.',
      )
    } finally {
      setSavingRoomKey(null)
    }
  }

  const restoreApiValues = () => {
    const restored = copySetpoints(setpoints)
    rooms.forEach((room) => {
      const roomKey = getRoomKey(room)
      const current = restored[roomKey] ?? createRoomSetpoints(room)
      restored[roomKey] = {
        ...current,
        activeGroup: room.setpointGroup,
        fullName: room.fullName,
        zone: room.zone,
        groups: {
          ...current.groups,
          ...createRoomSetpoints(room).groups,
        },
      }
    })
    setDraft(copySetpoints(restored))
    setEditingSetpointRoomKey(null)
    setEditingRoomKey(null)
    setErrors({})
    setRoomNameError('')
    onSave(restored, null)
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      icon={SlidersHorizontal}
      title="Temperature min / max setpoints"
      subtitle="Live room setpoints"
      size="max-w-6xl"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={restoreApiValues}
            disabled={
              loading ||
              rooms.length === 0 ||
              editingSetpointRoomKey !== null ||
              editingRoomKey !== null ||
              savingId !== null ||
              savingRoomKey !== null
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-scada-border bg-scada-card px-3 py-1.5 text-[10px] font-medium text-slate-300 transition hover:bg-scada-border hover:text-white"
          >
            <RotateCcw className="h-3 w-3" />
            Restore API values
          </button>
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
      <section className="rounded-xl border border-slate-200 bg-white p-3 text-slate-800 shadow-lg sm:p-4">
        <div className="mb-3 flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
          <Search className="h-4 w-4 shrink-0 text-sky-600" />
          <input
            type="search"
            value={roomSearch}
            onChange={(event) => setRoomSearch(event.target.value)}
            placeholder="Search room..."
            aria-label="Search room"
            className="min-w-0 flex-1 bg-transparent text-[11px] text-slate-800 outline-none placeholder:text-slate-400"
          />
          {roomSearch && (
            <button
              type="button"
              onClick={() => setRoomSearch('')}
              aria-label="Clear room search"
              className="rounded p-1 text-slate-400 transition hover:bg-slate-200 hover:text-slate-700"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="space-y-2.5">
          {loading && (
            <p
              role="status"
              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-4 text-center text-[11px] text-slate-500"
            >
              Loading room setpoints…
            </p>
          )}
          {error && (
            <div
              role="alert"
              className="flex items-center justify-between gap-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[10px] text-rose-700"
            >
              <span>{error}</span>
              <button
                type="button"
                onClick={onRetry}
                className="shrink-0 rounded-md border border-rose-300 px-2 py-1 font-semibold hover:bg-rose-100"
              >
                Retry
              </button>
            </div>
          )}
          {!loading && !error && rooms.length === 0 && (
            <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-4 text-center text-[11px] text-slate-500">
              No room setpoints were returned for rooms you can access.
            </p>
          )}
          {!loading && !error && rooms.length > 0 && filteredRooms.length === 0 && (
            <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-4 text-center text-[11px] text-slate-500">
              No rooms match "{roomSearch.trim()}".
            </p>
          )}
          {filteredRooms.map((room) => {
            const roomId = room.roomId
            const roomKey = getRoomKey(room)
            const roomSetpoints = draft[roomKey] ?? createRoomSetpoints(room)
            const group = room.setpointGroup
            const limits = roomSetpoints.groups[group] ?? createRoomSetpoints(room).groups[group]
            const isEditing = editingSetpointRoomKey === roomKey
            const isEditingRoomName = editingRoomKey === roomKey

            return (
              <article
                key={roomKey}
                className="grid gap-2 rounded-xl border border-scada-border bg-white p-2 shadow-sm sm:grid-cols-[100px_minmax(0,1fr)_150px] sm:items-stretch"
              >
                <div className="flex min-h-12 flex-col items-center justify-center gap-1 rounded-lg border border-scada-border bg-scada-sidebar px-2 py-2 text-center sm:min-h-0">
                  {isEditingRoomName ? (
                    <>
                      <input
                        autoFocus
                        value={roomNameDraft}
                        aria-label={`Room ID for ${room.fullName}`}
                        disabled={savingRoomKey !== null}
                        onChange={(event) => {
                          setRoomNameDraft(event.target.value)
                          setRoomNameError('')
                        }}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter') saveRoomName(room)
                          if (event.key === 'Escape') {
                            setEditingRoomKey(null)
                            setRoomNameError('')
                          }
                        }}
                        className="h-7 w-full rounded-md border border-sky-300 bg-white px-1 text-center text-[10px] font-semibold text-slate-800 outline-none focus:ring-1 focus:ring-sky-400"
                      />
                      <div className="flex gap-1">
                        <button
                          type="button"
                          onClick={() => saveRoomName(room)}
                          disabled={savingRoomKey !== null}
                          className="inline-flex h-6 items-center gap-1 rounded bg-sky-600 px-1.5 text-[8px] font-semibold text-white hover:bg-sky-500 disabled:opacity-50"
                        >
                          <Save className="h-2.5 w-2.5" />
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingRoomKey(null)
                            setRoomNameError('')
                          }}
                          disabled={savingRoomKey !== null}
                          className="inline-flex h-6 items-center gap-1 rounded border border-slate-500 px-1.5 text-[8px] font-semibold text-slate-200 hover:bg-slate-700 disabled:opacity-50"
                        >
                          <X className="h-2.5 w-2.5" />
                          Cancel
                        </button>
                      </div>
                      {roomNameError && (
                        <p role="alert" className="text-[8px] font-medium text-rose-300">
                          {roomNameError}
                        </p>
                      )}
                    </>
                  ) : (
                    <>
                      <span className="text-xs font-bold uppercase tracking-wide text-sky-300">
                        {roomId}
                      </span>
                      {room.zone && (
                        <span className="text-[9px] font-medium text-slate-300">{room.zone}</span>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setEditingRoomKey(roomKey)
                          setRoomNameDraft(roomId)
                          setRoomNameError('')
                        }}
                        disabled={
                          editingRoomKey !== null ||
                          savingRoomKey !== null ||
                          editingSetpointRoomKey !== null ||
                          savingId !== null
                        }
                        className="inline-flex items-center gap-1 text-[8px] font-semibold text-sky-300 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
                        aria-label={`Edit ${roomId} room ID`}
                      >
                        <Pencil className="h-2.5 w-2.5" />
                        Edit room
                      </button>
                    </>
                  )}
                </div>

                <div className="min-w-0 overflow-x-auto rounded-lg border border-slate-200 bg-slate-50">
                  <div className="min-w-[700px]">
                    <div className="grid grid-cols-[0.45fr_1fr_1fr_1fr_1fr_auto] gap-2 border-b border-slate-200 bg-slate-100 px-2 py-1.5 text-[9px] font-bold uppercase tracking-wider text-slate-500">
                      <span>Coil</span>
                      <span>Min Temp. °C</span>
                      <span>Max Temp. °C</span>
                      <span>Defrost Min. °C</span>
                      <span>Defrost Max. °C</span>
                      <span className="w-12" aria-hidden="true" />
                    </div>
                    {room.coils.map((coil) => {
                      const range = limits[coil.coilNo]
                      return (
                        <div
                          key={coil.coilNo}
                          className="grid grid-cols-[0.45fr_1fr_1fr_1fr_1fr_auto] items-center gap-2 border-b border-slate-100 px-2 py-1 last:border-b-0"
                        >
                          <span className="text-[10px] font-semibold text-slate-700">
                            {coil.coilNo}
                          </span>
                          {[
                            ['min', 'minimum'],
                            ['max', 'maximum'],
                            ['defrostMin', 'defrost minimum'],
                            ['defrostMax', 'defrost maximum'],
                          ].map(([field, label]) => (
                            <input
                              key={field}
                              type="number"
                              step="0.01"
                              value={range[field]}
                              disabled={!isEditing || savingId !== null || savingRoomKey !== null}
                              aria-label={`${room.fullName} Coil ${coil.coilNo} ${label} temperature`}
                              onChange={(event) =>
                                handleLimitChange(
                                  room,
                                  group,
                                  coil.coilNo,
                                  field,
                                  event.target.value,
                                )
                              }
                              className="h-7 w-full rounded-md border border-slate-200 bg-white px-2 font-mono text-[10px] tabular-nums text-slate-800 outline-none transition focus:border-sky-400 focus:ring-1 focus:ring-sky-400/40 disabled:cursor-default disabled:bg-white"
                            />
                          ))}
                          {isEditing ? (
                            <button
                              type="button"
                              onClick={() => saveCoil(room, coil)}
                              disabled={savingId !== null || savingRoomKey !== null}
                              title={`Save Coil ${coil.coilNo} only`}
                              aria-label={`Save ${roomId} Coil ${coil.coilNo} setpoint`}
                              className="inline-flex h-7 w-12 items-center justify-center gap-1 rounded-md bg-sky-600 text-[9px] font-semibold text-white transition hover:bg-sky-500 disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              <Save className="h-3 w-3" />
                              Save
                            </button>
                          ) : (
                            <span className="w-12" aria-hidden="true" />
                          )}
                        </div>
                      )
                    })}
                  </div>
                </div>

                <div className="flex flex-row items-center justify-center gap-2 rounded-lg bg-gradient-to-br from-sky-50 to-slate-100 p-2 sm:flex-col">
                  <div className="min-w-0 flex-1 sm:w-full">
                    <span className="mb-1 block text-[9px] font-semibold uppercase tracking-wider text-slate-500">
                      Setpoint group
                    </span>
                    <div className="flex h-8 items-center rounded-md border border-slate-300 bg-white px-2 text-[10px] font-medium text-slate-700">
                      {group}
                    </div>
                  </div>

                  {isEditing ? (
                    <div className="flex shrink-0 gap-1.5 sm:w-full">
                      <button
                        type="button"
                        onClick={() => {
                          if (savingId !== null || savingRoomKey !== null) return
                          setDraft((previous) => ({
                            ...previous,
                            [roomKey]: copySetpoints({
                              [roomKey]: setpoints[roomKey] ?? createRoomSetpoints(room),
                            })[roomKey],
                          }))
                          setEditingSetpointRoomKey(null)
                          setErrors((previous) => ({ ...previous, [roomKey]: '' }))
                        }}
                        disabled={savingId !== null || savingRoomKey !== null}
                        className="inline-flex h-8 items-center justify-center gap-1 rounded-lg border border-scada-border bg-scada-card px-2 text-[10px] font-medium text-slate-300 transition hover:bg-scada-border hover:text-white sm:flex-1"
                      >
                        <X className="h-3 w-3" />
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={savingId !== null || savingRoomKey !== null}
                        onClick={() => saveRoom(room)}
                        className="inline-flex h-8 items-center justify-center gap-1 rounded-lg bg-sky-600 px-2 text-[10px] font-semibold text-white transition hover:bg-sky-500 sm:flex-1"
                      >
                        <Save className="h-3 w-3" />
                        {savingId === `room-${roomKey}` ? 'Saving…' : 'Save room'}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setEditingSetpointRoomKey(roomKey)}
                      disabled={
                        editingSetpointRoomKey !== null ||
                        editingRoomKey !== null ||
                        savingId !== null ||
                        savingRoomKey !== null
                      }
                      className="h-8 shrink-0 rounded-lg bg-sky-600 px-3 text-[10px] font-semibold text-white shadow-sm transition hover:bg-sky-500 disabled:cursor-not-allowed disabled:opacity-50 sm:w-full"
                    >
                      Modify
                    </button>
                  )}
                  {errors[roomKey] && (
                    <p role="alert" className="text-[9px] font-medium text-red-600 sm:w-full">
                      {errors[roomKey]}
                    </p>
                  )}
                </div>
              </article>
            )
          })}
        </div>
      </section>
    </Modal>
  )
}
