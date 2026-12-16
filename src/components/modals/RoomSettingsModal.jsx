import { useEffect, useMemo, useState } from 'react'
import {
  Building2,
  Check,
  DoorOpen,
  Pencil,
  RotateCw,
  Server,
  Thermometer,
  X,
} from 'lucide-react'
import Modal from '../Modal'

function SettingField({ label, value }) {
  return (
    <label className="block min-w-0">
      <span className="mb-1 block text-[9px] font-semibold uppercase tracking-wider text-slate-500">
        {label}
      </span>
      <input
        readOnly
        value={value || '—'}
        className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11px] font-medium text-slate-700 outline-none"
      />
    </label>
  )
}

export default function RoomSettingsModal({
  open,
  onClose,
  mac,
  macOptions,
  onSelectMac,
  rooms,
  loading,
  error,
  onRetry,
  onSaveRoomId,
}) {
  const [selectedRoomId, setSelectedRoomId] = useState('')
  const [editingRoomId, setEditingRoomId] = useState(false)
  const [roomIdDraft, setRoomIdDraft] = useState('')
  const [saveError, setSaveError] = useState('')
  const [saving, setSaving] = useState(false)
  const selectedRoom = useMemo(
    () => rooms.find((room) => room.roomId === selectedRoomId) ?? rooms[0] ?? null,
    [rooms, selectedRoomId],
  )

  useEffect(() => {
    if (open && selectedRoom && !rooms.some((room) => room.roomId === selectedRoomId)) {
      setSelectedRoomId(selectedRoom.roomId)
    }
  }, [open, rooms, selectedRoom, selectedRoomId])

  useEffect(() => {
    if (!open || !selectedRoom) return
    setRoomIdDraft(selectedRoom.roomId)
    setEditingRoomId(false)
    setSaveError('')
  }, [open, mac, selectedRoom?.roomId])

  const coilCount = rooms.reduce((total, room) => total + room.coils.length, 0)

  const handleSaveRoomId = async () => {
    const nextRoomId = roomIdDraft.trim().toLowerCase()
    if (!nextRoomId) {
      setSaveError('Room ID cannot be empty.')
      return
    }
    if (
      rooms.some(
        (room) =>
          room.roomId !== selectedRoom.roomId &&
          room.roomId.toLowerCase() === nextRoomId.toLowerCase(),
      )
    ) {
      setSaveError(`Room ID "${nextRoomId}" already exists on this host.`)
      return
    }
    if (nextRoomId === selectedRoom.roomId) {
      setEditingRoomId(false)
      setSaveError('')
      return
    }

    setSaving(true)
    setSaveError('')
    try {
      await onSaveRoomId(mac, selectedRoom.roomId, nextRoomId)
      setSelectedRoomId(nextRoomId)
      setRoomIdDraft(nextRoomId)
      setEditingRoomId(false)
    } catch (saveErrorValue) {
      setSaveError(
        saveErrorValue instanceof Error ? saveErrorValue.message : 'Unable to save the room ID.',
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      icon={Building2}
      title="Room Settings"
      subtitle="Room configuration overview"
      size="max-w-6xl"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[10px] text-slate-500">
            Only the Room ID can be changed. Other room configuration fields are read-only.
          </span>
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
      <div className="space-y-3">
        <section className="grid gap-3 sm:grid-cols-[minmax(0,1.4fr)_repeat(2,minmax(120px,0.6fr))]">
          <label className="block min-w-0 rounded-xl border border-slate-200 bg-white p-3">
            <span className="mb-1 block text-[9px] font-semibold uppercase tracking-wider text-slate-500">
              Host
            </span>
            <select
              value={mac}
              onChange={(event) => onSelectMac(event.target.value)}
              disabled={macOptions.length === 0 || editingRoomId || saving}
              aria-label="Select host for room settings"
              className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-[11px] font-medium text-slate-700 outline-none transition focus:border-sky-400 focus:ring-1 focus:ring-sky-400/40 disabled:opacity-60"
            >
              {macOptions.map((option) => (
                <option key={option.mac} value={option.mac}>
                  {option.host || 'Host'}
                </option>
              ))}
            </select>
          </label>

          <SummaryCard icon={DoorOpen} label="Rooms" value={rooms.length} />
          <SummaryCard icon={Thermometer} label="Coils" value={coilCount} />
        </section>

        {loading && (
          <p
            role="status"
            className="rounded-xl border border-scada-border bg-scada-card/50 px-3 py-6 text-center text-[11px] text-slate-400"
          >
            Loading room settings…
          </p>
        )}

        {error && (
          <div
            role="alert"
            className="flex items-center justify-between gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-[10px] text-rose-200"
          >
            <span>{error}</span>
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex shrink-0 items-center gap-1 rounded-md border border-rose-400/30 px-2 py-1 font-semibold hover:bg-rose-500/10"
            >
              <RotateCw className="h-3 w-3" />
              Retry
            </button>
          </div>
        )}

        {!loading && !error && rooms.length === 0 && (
          <p className="rounded-xl border border-scada-border bg-scada-card/50 px-3 py-6 text-center text-[11px] text-slate-400">
            No room settings are available for this host.
          </p>
        )}

        {!loading && !error && selectedRoom && (
          <div className="grid gap-3 lg:grid-cols-[minmax(190px,0.7fr)_minmax(0,1.8fr)]">
            <section className="overflow-hidden rounded-xl border border-scada-border bg-scada-bg/50">
              <div className="flex items-center justify-between border-b border-scada-border px-3 py-2.5">
                <div>
                  <h3 className="text-[11px] font-semibold text-slate-200">Rooms</h3>
                  <p className="mt-0.5 text-[9px] text-slate-500">Select a room to preview</p>
                </div>
                <span className="rounded-md border border-scada-border bg-scada-card px-2 py-1 text-[9px] font-semibold text-slate-400">
                  {rooms.length}
                </span>
              </div>
              <div className="max-h-72 space-y-1 overflow-y-auto p-2">
                {rooms.map((room) => (
                  <button
                    key={room.roomId}
                    type="button"
                    onClick={() => setSelectedRoomId(room.roomId)}
                    disabled={editingRoomId || saving}
                    aria-pressed={selectedRoomId === room.roomId}
                    className={`w-full rounded-lg border px-2.5 py-2 text-left transition disabled:cursor-not-allowed ${
                      selectedRoomId === room.roomId
                        ? 'border-sky-500/50 bg-sky-500/10'
                        : 'border-transparent hover:border-scada-border hover:bg-scada-card/60'
                    }`}
                  >
                    <span className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-slate-200">{room.roomId}</span>
                      <span className="text-[9px] text-slate-500">
                        {room.coils.length} coil{room.coils.length === 1 ? '' : 's'}
                      </span>
                    </span>
                    <span className="mt-1 block truncate text-[9px] text-slate-400">
                      {room.fullName}
                    </span>
                  </button>
                ))}
              </div>
            </section>

            <section className="min-w-0 space-y-3 rounded-xl border border-slate-200 bg-white p-3 sm:p-4">
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-3">
                <div className="flex items-start gap-2">
                  <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-sky-50 text-sky-700">
                    <Building2 className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-xs font-bold text-slate-800">{selectedRoom.roomId}</h3>
                    <p className="mt-0.5 truncate text-[10px] text-slate-500">
                      {selectedRoom.fullName}
                    </p>
                  </div>
                </div>
                {editingRoomId ? (
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setRoomIdDraft(selectedRoom.roomId)
                        setEditingRoomId(false)
                        setSaveError('')
                      }}
                      disabled={saving}
                      className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-[10px] font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
                    >
                      <X className="h-3 w-3" />
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveRoomId}
                      disabled={saving || !roomIdDraft.trim()}
                      className="inline-flex h-8 items-center gap-1 rounded-lg bg-sky-600 px-2.5 text-[10px] font-semibold text-white transition hover:bg-sky-500 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Check className="h-3 w-3" />
                      {saving ? 'Saving…' : 'Save'}
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setRoomIdDraft(selectedRoom.roomId)
                      setEditingRoomId(true)
                      setSaveError('')
                    }}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 px-2.5 text-[10px] font-semibold text-sky-700 transition hover:bg-sky-100"
                  >
                    <Pencil className="h-3 w-3" />
                    Edit room
                  </button>
                )}
              </div>

              <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
                <label className="block min-w-0">
                  <span className="mb-1 block text-[9px] font-semibold uppercase tracking-wider text-slate-500">
                    Room ID
                  </span>
                  <input
                    value={editingRoomId ? roomIdDraft : selectedRoom.roomId}
                    onChange={(event) => setRoomIdDraft(event.target.value)}
                    readOnly={!editingRoomId}
                    aria-label="Room ID"
                    className={`h-9 w-full rounded-lg border px-2.5 text-[11px] font-medium outline-none transition ${
                      editingRoomId
                        ? 'border-sky-300 bg-white text-slate-800 focus:ring-1 focus:ring-sky-400/40'
                        : 'border-slate-200 bg-slate-50 text-slate-700'
                    }`}
                  />
                </label>
                <SettingField label="Room name" value={selectedRoom.fullName} />
                <SettingField label="Group / Zone" value={selectedRoom.zone} />
                <SettingField label="Setpoint group" value={selectedRoom.setpointGroup} />
              </div>
              {saveError && (
                <p role="alert" className="text-[10px] font-medium text-rose-600">
                  {saveError}
                </p>
              )}

              <div className="overflow-hidden rounded-lg border border-slate-200">
                <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-3 py-2">
                  <div className="flex items-center gap-1.5">
                    <Thermometer className="h-3.5 w-3.5 text-sky-700" />
                    <h4 className="text-[10px] font-bold uppercase tracking-wider text-slate-600">
                      Coil configuration
                    </h4>
                  </div>
                  <span className="text-[9px] text-slate-500">
                    {selectedRoom.coils.length} configured
                  </span>
                </div>
                <div className="max-h-64 overflow-auto">
                  <table className="w-full min-w-[650px] border-collapse text-left">
                    <thead className="sticky top-0 bg-white">
                      <tr className="border-b border-slate-200 text-[9px] uppercase tracking-wider text-slate-500">
                        <th className="px-3 py-2 font-semibold">Coil</th>
                        <th className="px-3 py-2 font-semibold">Device</th>
                        <th className="px-3 py-2 font-semibold">Point</th>
                        <th className="px-3 py-2 font-semibold">Min / Max °C</th>
                        <th className="px-3 py-2 font-semibold">Defrost °C</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedRoom.coils.map((coil) => (
                        <tr key={coil.coilNo} className="border-b border-slate-100 last:border-0">
                          <td className="px-3 py-2 text-[10px] font-semibold text-slate-700">
                            Coil {coil.coilNo}
                          </td>
                          <td className="px-3 py-2 text-[10px] text-slate-600">
                            {coil.deviceId || '—'}
                          </td>
                          <td className="px-3 py-2 text-[10px] text-slate-600">
                            {coil.pointId || '—'}
                          </td>
                          <td className="px-3 py-2 font-mono text-[10px] tabular-nums text-slate-600">
                            {coil.min} / {coil.max}
                          </td>
                          <td className="px-3 py-2 font-mono text-[10px] tabular-nums text-slate-600">
                            {coil.defrostMin} / {coil.defrostMax}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {selectedRoom.coils.some((coil) => coil.xwebUrl) && (
                <div className="flex min-w-0 items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                  <Server className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500" />
                  <div className="min-w-0">
                    <p className="text-[9px] font-semibold uppercase tracking-wider text-slate-500">
                      XWEB host
                    </p>
                    <p className="mt-0.5 break-all font-mono text-[9px] text-slate-600">
                      {selectedRoom.coils.find((coil) => coil.xwebUrl)?.xwebUrl}
                    </p>
                  </div>
                </div>
              )}
            </section>
          </div>
        )}
      </div>
    </Modal>
  )
}

function SummaryCard({ icon: Icon, label, value }) {
  return (
    <div className="flex items-center gap-2.5 rounded-xl border border-scada-border bg-scada-bg/50 px-3 py-2.5">
      <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-sky-500/20 bg-sky-500/10 text-sky-300">
        <Icon className="h-4 w-4" />
      </div>
      <div>
        <p className="text-[9px] font-semibold uppercase tracking-wider text-slate-500">{label}</p>
        <p className="mt-0.5 text-sm font-bold tabular-nums text-slate-100">{value}</p>
      </div>
    </div>
  )
}
