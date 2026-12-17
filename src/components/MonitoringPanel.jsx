import { useRef, useState } from 'react'
import {
  Check,
  Download,
  Grid3x3,
  Maximize2,
  MoreVertical,
  Radio,
  RefreshCw,
  Snowflake,
  Thermometer,
  TriangleAlert,
  Pencil,
} from 'lucide-react'
import CoilCard from './CoilCard'
import TemperatureChart from './TemperatureChart'
import { formatClock } from '../lib/format'
import { useClickOutside } from '../hooks/useClickOutside'

function Stat({ label, value }) {
  return (
    <div className="flex items-baseline gap-1.5">
      <span className="text-[8px] font-semibold uppercase tracking-[0.14em] text-slate-400">
        {label}
      </span>
      <span className="font-mono text-[11px] font-bold tabular-nums text-slate-700">{value}</span>
    </div>
  )
}

export default function MonitoringPanel({
  room,
  coilLimits,
  data,
  dataError,
  timeError,
  presetLabel,
  rangeLabel,
  isRefreshing,
  visibleSeries,
  onToggleSeries,
  showGrid,
  showDefrost,
  onToggleGrid,
  onToggleDefrost,
  onExport,
  onRefresh,
  onFullscreen,
  onOpenSetpoint,
  panelRef,
  coils,
  defrosting,
  isChartAdministrator,
  canEditChart,
  chartEditMode,
  pendingChartEdits,
  chartSaving,
  chartSaveProgress,
  coilSimulationConfigs,
  simulationSettingsLoading,
  simulationSettingsError,
  onChartEditModeChange,
  onStageChartEdit,
  onUndoChartEdit,
  onCancelChartEdits,
  onSaveChartEdits,
}) {
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef(null)
  useClickOutside(menuRef, () => setMenuOpen(false), menuOpen)

  const visibleCoils = coils.filter(
    (coil) =>
      !coil.isSetpoint &&
      !/\bset[\s_-]?point\b/i.test(coil.name ?? ''),
  )
  const setpointCoil = coils.find(
    (coil) =>
      coil.isSetpoint ||
      /\bset[\s_-]?point\b/i.test(coil.name ?? ''),
  )
  const setpointValue =
    setpointCoil && Number.isFinite(setpointCoil.temp)
      ? setpointCoil.temp
      : null
  const over = coils.some(
    (coil) =>
      !coil.isSetpoint &&
      !/\bset[\s_-]?point\b/i.test(coil.name ?? '') &&
      (coil.temp < coilLimits[coil.index].min || coil.temp > coilLimits[coil.index].max),
  )

  const choose = (action) => {
    setMenuOpen(false)
    action()
  }

  return (
    <main
      ref={panelRef}
      className="relative flex min-w-0 flex-1 flex-col rounded-2xl border border-slate-200 bg-white p-4 text-slate-800 shadow-panel sm:p-5"
    >
      {/* ── Panel header ─────────────────────────────────── */}
      <div className="border-b border-slate-200 pb-3.5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="truncate text-xl font-bold tracking-tight text-sky-950 sm:text-2xl">
              {room.roomId ?? room.id}
            </h2>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <div className="hidden items-center rounded-xl border border-slate-200 bg-white px-3 py-1.5 sm:flex">
              <img
                src="/brand/scgjwd-logo-blue.png"
                alt="SCG JWD Logistics"
                className="h-7 w-auto max-w-[150px] object-contain"
              />
            </div>

            <div className="relative" ref={menuRef}>
              <button
                type="button"
                onClick={() => setMenuOpen((open) => !open)}
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                title="Chart options"
                className="grid h-8 w-8 place-items-center rounded-lg border border-slate-200 bg-white text-slate-500 transition hover:border-sky-300 hover:bg-sky-50 hover:text-sky-700"
              >
                <MoreVertical className="h-4 w-4" />
              </button>

              {menuOpen && (
                <div
                  role="menu"
                  aria-label="Chart options"
                  className="absolute right-0 top-full z-30 mt-2 w-56 origin-top-right animate-rise rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl"
                >
                  <p className="px-2.5 pb-1 pt-1 text-[8px] font-bold uppercase tracking-[0.16em] text-slate-400">
                    Chart options
                  </p>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => choose(onRefresh)}
                    disabled={isRefreshing}
                    className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[11px] font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-900 disabled:opacity-50"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 text-slate-400 ${isRefreshing ? 'animate-spin' : ''}`} />
                    <span className="flex-1">Refresh telemetry</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => choose(onExport)}
                    className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[11px] font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
                  >
                    <Download className="h-3.5 w-3.5 text-slate-400" />
                    <span className="flex-1">Export chart data</span>
                    <span className="font-mono text-[8px] uppercase text-slate-400">CSV</span>
                  </button>

                  <div className="my-1 h-px bg-slate-100" />

                  <button
                    type="button"
                    role="menuitemcheckbox"
                    aria-checked={showGrid}
                    onClick={onToggleGrid}
                    className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[11px] font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
                  >
                    <Grid3x3 className="h-3.5 w-3.5 text-slate-400" />
                    <span className="flex-1">Chart grid</span>
                    {showGrid && <Check className="h-3.5 w-3.5 text-sky-500" />}
                  </button>
                  <button
                    type="button"
                    role="menuitemcheckbox"
                    aria-checked={showDefrost}
                    onClick={onToggleDefrost}
                    className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[11px] font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
                  >
                    <Snowflake className="h-3.5 w-3.5 text-slate-400" />
                    <span className="flex-1">Defrost shading</span>
                    {showDefrost && <Check className="h-3.5 w-3.5 text-sky-500" />}
                  </button>

                  <div className="my-1 h-px bg-slate-100" />

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => choose(onFullscreen)}
                    className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[11px] font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
                  >
                    <Maximize2 className="h-3.5 w-3.5 text-slate-400" />
                    <span className="flex-1">Fullscreen</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[9px] font-semibold text-slate-500">
            <Thermometer className="h-3 w-3 text-sky-500" />
            {data?.series.length ?? 0} sensors
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[9px] font-semibold text-slate-500">
            <Radio className="h-3 w-3 text-emerald-500" />
            Synced {data ? formatClock(new Date(data.end)) : '—'}
          </span>
          {over && (
            <button
              type="button"
              onClick={onOpenSetpoint}
              className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[8px] font-bold uppercase tracking-[0.1em] text-amber-700 transition hover:bg-amber-100"
            >
              <TriangleAlert className="h-3 w-3" />
              Outside range
            </button>
          )}
        </div>
      </div>

      {/* ── Chart ────────────────────────────────────────── */}
      <div className="flex flex-1 flex-col pt-4">
        <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
          <div className="flex min-w-0 flex-1 items-end justify-between gap-3">
            <div className="min-w-0">
              <h3 className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400">
                Sensor / Setpoint Values (°C) vs Time Range
              </h3>
              <p className="mt-0.5 text-[10px] text-slate-500">
                <span className="font-semibold text-slate-600">{presetLabel}</span> window
                <span className="mx-1 text-slate-300">·</span>
                {rangeLabel}
              </p>
            </div>
            {isChartAdministrator === true && canEditChart === true && (
              <button
                type="button"
                disabled={!data || isRefreshing || chartSaving}
                onClick={() => onChartEditModeChange(!chartEditMode)}
                aria-pressed={chartEditMode}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[10px] font-semibold transition ${
                  chartEditMode
                    ? 'border-amber-400 bg-amber-100 text-amber-900'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-sky-300 hover:bg-sky-50 hover:text-sky-800'
                } disabled:cursor-not-allowed disabled:opacity-40`}
              >
                <Pencil className="h-3 w-3" />
                {chartEditMode ? 'Exit Edit Mode' : 'Edit / Simulate Mode'}
              </button>
            )}
          </div>

          {data && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-1.5">
              <Stat label="Avg" value={`${data.stats.avg.toFixed(1)}°`} />
              <Stat label="Min" value={`${data.stats.min.toFixed(1)}°`} />
              <Stat label="Max" value={`${data.stats.max.toFixed(1)}°`} />
              {data.hasDefrostData && (
                <Stat label="Defrost" value={`${data.defrosts.length}×`} />
              )}
            </div>
          )}
        </div>

        <div className="mt-2.5 flex min-h-[320px] flex-1 flex-col">
          {data && dataError && (
            <p
              role="status"
              className="mb-2 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[10px] text-amber-800"
            >
              Some telemetry requests failed; displaying available readings. {dataError}
            </p>
          )}
          <TemperatureChart
            data={data}
            dataError={dataError}
            visibleSeries={visibleSeries}
            onToggleSeries={onToggleSeries}
            showGrid={showGrid}
            showDefrost={showDefrost}
            loading={isRefreshing}
            timeError={timeError}
            canEdit={canEditChart}
            editMode={chartEditMode}
            pendingEdits={pendingChartEdits}
            saving={chartSaving}
            saveProgress={chartSaveProgress}
            coilSimulationConfigs={coilSimulationConfigs}
            simulationSettingsLoading={simulationSettingsLoading}
            simulationSettingsError={simulationSettingsError}
            onStageEdit={onStageChartEdit}
            onUndo={onUndoChartEdit}
            onCancel={onCancelChartEdits}
            onSave={onSaveChartEdits}
          />
        </div>
      </div>

      {/* ── Coil units ───────────────────────────────────── */}
      <div className="mt-4 border-t border-slate-200 pt-3.5">
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <h3 className="text-[9px] font-bold uppercase tracking-[0.18em] text-slate-400">
            Cooling Coil / Setpoint Readings
          </h3>
          <div className="flex items-center gap-3">
            <span className="hidden text-[9px] font-medium text-slate-400 sm:inline">
              {room.roomId ?? room.id} · {visibleCoils.length} readings
            </span>
          </div>
        </div>

        <div className="grid gap-2.5 md:grid-cols-3">
          {visibleCoils.length === 0 ? (
            <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-4 text-center text-[11px] text-slate-500 md:col-span-3">
              No coil readings are available for this room and time range.
            </p>
          ) : visibleCoils.map((coil) => (
              <CoilCard
                key={coil.index}
                coil={coil}
                limits={coilLimits[coil.index]}
                setpointValue={setpointValue}
                defrosting={Boolean(defrosting[`${room.id}-${coil.index}`])}
              />
            ))}
        </div>
      </div>
    </main>
  )
}
