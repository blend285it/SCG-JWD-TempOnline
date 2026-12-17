import {
  AlertCircle,
  CalendarClock,
  Download,
  FileSpreadsheet,
  RefreshCw,
  SlidersHorizontal,
} from 'lucide-react'
function PresetOption({ preset, active, onSelect }) {
  return (
    <label
      className={`group flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-2 text-[11px] font-medium transition xl:justify-center xl:gap-0 xl:px-1.5 xl:py-1.5 xl:text-[10px] ${
        active
          ? 'border-sky-400/60 bg-sky-500/10 text-sky-100 shadow-sm shadow-sky-950/40'
          : 'border-scada-border bg-scada-card/80 text-slate-300 hover:border-sky-500/50 hover:bg-scada-border/70 hover:text-white'
      }`}
    >
      <input
        type="radio"
        name="time-range-preset"
        value={preset.id}
        checked={active}
        onChange={() => onSelect(preset.id)}
        className="sr-only"
      />
      <span
        className={`grid h-3.5 w-3.5 shrink-0 place-items-center rounded-full border transition xl:hidden ${
          active ? 'border-sky-400' : 'border-slate-500 group-hover:border-sky-500'
        }`}
      >
        {active && <span className="h-1.5 w-1.5 rounded-full bg-sky-400 shadow-[0_0_6px_rgba(56,189,248,0.9)]" />}
      </span>
      <span>{preset.label}</span>
    </label>
  )
}

export default function Sidebar({
  currentUsername,
  rooms,
  selectedRoomId,
  onSelectRoom,
  presets,
  preset,
  onPreset,
  fromInput,
  toInput,
  nowMode,
  onFromChange,
  onToChange,
  onNowToggle,
  onRefresh,
  onExport,
  onExportAll,
  isRefreshing,
  timeError,
  roomTemperatures,
  telemetryError,
  telemetryLoading,
  telemetrySensorCount,
  roomEmptyMessage,
}) {
  const availableRoomCount = Object.values(roomTemperatures).filter(Number.isFinite).length
  const roomsBySetpointGroup = rooms.reduce((groups, room) => {
    const group = room.setpointGroup?.trim() || 'Unassigned'
    if (!groups.has(group)) groups.set(group, [])
    groups.get(group).push(room)
    return groups
  }, new Map())
  const sortedSetpointGroups = [...roomsBySetpointGroup.entries()].sort(([left], [right]) => {
    if (left === 'Unassigned') return 1
    if (right === 'Unassigned') return -1
    const leftNumber = Number(String(left).match(/(\d+)/)?.[1] ?? Number.MAX_SAFE_INTEGER)
    const rightNumber = Number(String(right).match(/(\d+)/)?.[1] ?? Number.MAX_SAFE_INTEGER)
    return leftNumber - rightNumber || left.localeCompare(right)
  })

  return (
    <aside className="flex w-full shrink-0 flex-col gap-2.5 xl:h-full xl:min-h-0 xl:w-80 xl:gap-2.5 xl:overflow-hidden xl:pr-0.5">
      {/* ── Welcome + cold room selector ───────────────────── */}
      <section className="shrink-0 overflow-hidden rounded-xl border border-scada-border bg-scada-sidebar shadow-panel xl:max-h-[45vh]">
        <div className="flex items-center justify-between gap-2 border-b border-scada-border px-3.5 py-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="relative grid h-8 w-8 shrink-0 place-items-center rounded-full bg-gradient-to-br from-sky-500 to-blue-700 text-xs font-bold text-white ring-2 ring-sky-400/20">
              A
              <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-scada-sidebar bg-emerald-400" />
            </div>
            <div className="min-w-0">
              <p className="text-[9px] font-medium uppercase tracking-[0.16em] text-slate-400">
                Welcome
              </p>
              <p className="truncate text-[13px] font-semibold text-slate-100">{currentUsername}</p>
            </div>
          </div>
          <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-emerald-300">
            Online
          </span>
        </div>

        <div className="p-3.5">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-[9px] font-semibold uppercase tracking-[0.16em] text-slate-400">
              Cold rooms
            </h2>
          </div>

          {sortedSetpointGroups.length > 0 ? (
            <div className="space-y-2 pb-4 xl:max-h-[calc(45vh-85px)] xl:overflow-y-auto xl:pb-6 xl:pr-1 xl:scrollbar-none">
              {sortedSetpointGroups.map(([group, groupRooms]) => (
                <div
                  key={group}
                  className="rounded-lg border border-scada-border/80 bg-scada-card/50 p-2"
                >
                  <p className="mb-1.5 text-[8px] font-semibold uppercase tracking-[0.14em] text-sky-300">
                    {group}
                  </p>
                  <div className="grid grid-cols-4 gap-1.5">
                    {groupRooms.map((room) => {
                      const active = room.id === selectedRoomId
                      return (
                        <button
                          key={room.id}
                          type="button"
                          onClick={() => onSelectRoom(room.id)}
                          aria-pressed={active}
                          title={room.roomId}
                          className={`rounded-lg border px-1 py-1.5 text-[11px] font-medium transition xl:text-[10px] ${
                            active
                              ? 'border-sky-300 bg-sky-500 font-bold text-white shadow-md shadow-sky-500/25'
                              : 'border-scada-border bg-scada-card text-slate-300 hover:border-sky-600/70 hover:bg-scada-border hover:text-white'
                          }`}
                        >
                          <span className="block whitespace-nowrap text-center">{room.roomId}</span>
                        </button>
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>
          ) : (
              <p className="col-span-4 rounded-lg border border-scada-border bg-scada-card/60 px-2 py-3 text-center text-[10px] text-slate-400">
                {roomEmptyMessage}
              </p>
          )}
        </div>
      </section>

      {/* ── Selected data + time range ─────────────────────── */}
      <section className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-scada-border bg-scada-sidebar shadow-panel">
        <div className="border-b border-scada-border px-3.5 py-2.5">
          <h2 className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-300">
            <SlidersHorizontal className="h-3.5 w-3.5 text-sky-400" />
            Selected data
          </h2>
        </div>

        <div className="space-y-3 p-3.5">
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4 xl:grid-cols-4">
            {presets.map((option) => (
              <PresetOption
                key={option.id}
                preset={option}
                active={preset === option.id}
                onSelect={onPreset}
              />
            ))}
          </div>

          <div className="space-y-2 border-t border-scada-border pt-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
                Time range
              </span>
              <span className="font-mono text-[9px] uppercase tracking-wider text-slate-500">
                local time
              </span>
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-1">
              <div>
                <label
                  htmlFor="range-from"
                  className="mb-1 flex items-center justify-between text-[10px] text-slate-400"
                >
                  <span>From :</span>
                </label>
                <div className="relative">
                  <CalendarClock className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-sky-500/80" />
                  <input
                    id="range-from"
                    type="datetime-local"
                    value={fromInput}
                    max={toInput}
                    onChange={(event) => onFromChange(event.target.value)}
                    className="w-full rounded-lg border border-sky-600/50 bg-scada-card py-1.5 pl-8 pr-2 font-mono text-[10px] text-sky-100 outline-none transition focus:border-sky-400 focus:ring-1 focus:ring-sky-400/40"
                  />
                </div>
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label htmlFor="range-to" className="text-[10px] text-slate-400">
                    To :
                  </label>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={nowMode}
                    onClick={onNowToggle}
                    className="flex items-center gap-1.5 text-[10px] font-medium text-sky-300 transition hover:text-sky-200"
                  >
                    <span
                      className={`relative h-4 w-7 rounded-full transition ${
                        nowMode ? 'bg-sky-500' : 'bg-scada-border'
                      }`}
                    >
                      <span
                        className={`absolute top-0.5 h-3 w-3 rounded-full bg-white shadow transition-all ${
                          nowMode ? 'left-3.5' : 'left-0.5'
                        }`}
                      />
                    </span>
                    Now
                  </button>
                </div>
                <div className="relative">
                  <CalendarClock className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-sky-500/80" />
                  <input
                    id="range-to"
                    type="datetime-local"
                    value={toInput}
                    min={fromInput}
                    disabled={nowMode}
                    onChange={(event) => onToChange(event.target.value)}
                    className="w-full rounded-lg border border-sky-600/50 bg-scada-card py-1.5 pl-8 pr-2 font-mono text-[10px] text-sky-100 outline-none transition focus:border-sky-400 focus:ring-1 focus:ring-sky-400/40 disabled:cursor-not-allowed disabled:opacity-55"
                  />
                </div>
              </div>
            </div>

            {timeError && (
              <p className="flex items-start gap-1.5 rounded-md border border-rose-500/20 bg-rose-500/10 px-2 py-1.5 text-[10px] leading-snug text-rose-300">
                <AlertCircle className="mt-0.5 h-3 w-3 shrink-0" />
                {timeError}
              </p>
            )}
          </div>

        </div>

        <div className="mt-auto border-t border-scada-border p-3.5">
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4 xl:grid-cols-2">
            <button
              type="button"
              onClick={onRefresh}
              disabled={isRefreshing || Boolean(timeError)}
              className="col-span-2 flex items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-[11px] font-semibold text-white shadow-md shadow-blue-950/40 transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
              {isRefreshing ? 'Refreshing telemetry…' : 'Refresh'}
            </button>
            <button
              type="button"
              onClick={onExport}
              disabled={Boolean(timeError)}
              className="flex items-center justify-center gap-1.5 rounded-lg border border-scada-border bg-scada-card px-2 py-1.5 text-[10px] font-medium text-slate-200 transition hover:border-sky-600/70 hover:bg-scada-border disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              Export
            </button>
            <button
              type="button"
              onClick={onExportAll}
              disabled={Boolean(timeError)}
              className="flex items-center justify-center gap-1.5 rounded-lg border border-scada-border bg-scada-card px-2 py-1.5 text-[10px] font-medium text-slate-200 transition hover:border-sky-600/70 hover:bg-scada-border"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Export all
            </button>
          </div>

          <div className="mt-2.5 flex items-center justify-end text-[9px] text-slate-500">
            <span className="font-mono">
              {availableRoomCount} rooms · {telemetrySensorCount} sensors
            </span>
          </div>
        </div>
      </section>
    </aside>
  )
}
