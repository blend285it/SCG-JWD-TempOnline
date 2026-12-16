import { Fan, Info, Loader2, Play, Snowflake } from 'lucide-react'
import Modal from '../Modal'

const LAST_DEFROST = ['3 h ago', '5 h ago', '1 h ago']

export default function DefrostModal({
  open,
  onClose,
  room,
  coils,
  defrosting,
  onStart,
  onStartAll,
  setpoints,
}) {
  const activeCount = coils.filter((coil) =>
    Boolean(defrosting[`${room.id}-${coil.index}`]),
  ).length

  return (
    <Modal
      open={open}
      onClose={onClose}
      icon={Snowflake}
      title="Defrost control"
      subtitle={`${room.roomId ?? room.id} · evaporator coil units`}
      size="max-w-lg"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={onStartAll}
            disabled={activeCount === coils.length}
            className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/30 bg-sky-500/10 px-3 py-1.5 text-[10px] font-semibold text-sky-200 transition hover:bg-sky-500/20 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Play className="h-3 w-3" />
            Start all coils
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
      <div className="mb-3 flex items-start gap-2 rounded-lg border border-sky-500/20 bg-sky-500/5 px-3 py-2 text-[10px] leading-relaxed text-sky-200">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-400" />
        Automatic defrost runs every 8 hours per coil. Manual cycles are simulated for this demo
        and last 12 seconds.
      </div>

      <div className="space-y-2">
        {coils.map((coil) => {
          const active = Boolean(defrosting[`${room.id}-${coil.index}`])
          const roomSetpoints = setpoints?.[room.id]
          const activeGroup = roomSetpoints?.activeGroup
          const defrostRange = roomSetpoints?.groups?.[activeGroup]?.[coil.index]

          return (
            <div
              key={coil.index}
              className={`flex items-center justify-between gap-3 rounded-xl border px-3 py-2.5 transition ${
                active
                  ? 'border-sky-500/40 bg-sky-500/10'
                  : 'border-scada-border bg-scada-card/60'
              }`}
            >
              <div className="flex min-w-0 items-center gap-3">
                <div
                  className={`grid h-10 w-10 shrink-0 place-items-center rounded-lg border ${
                    active
                      ? 'border-sky-500/40 bg-sky-500/15'
                      : 'border-scada-border bg-scada-bg'
                  }`}
                >
                  <Fan
                    className={`h-5 w-5 ${
                      active
                        ? 'animate-fan-spin-slow text-sky-300'
                        : 'animate-fan-spin text-sky-400'
                    }`}
                    strokeWidth={1.6}
                  />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold text-slate-100">
                    {coil.name}
                    <span className="ml-1.5 font-mono text-[10px] font-medium text-slate-400">
                      {coil.temp.toFixed(2)} {coil.unit || '°C'}
                    </span>
                  </p>
                  <p className="text-[9px] text-slate-500">
                    Last defrost {LAST_DEFROST[coil.index - 1]} · next cycle in 4–6 h
                    {defrostRange && (
                      <>
                        {' '}· Defrost {defrostRange.defrostMin.toFixed(1)}°
                        –{defrostRange.defrostMax.toFixed(1)}°
                      </>
                    )}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onStart(coil.index)}
                disabled={active}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[10px] font-semibold transition ${
                  active
                    ? 'cursor-wait border border-sky-500/30 bg-sky-500/10 text-sky-300'
                    : 'bg-sky-500 text-white hover:bg-sky-400'
                }`}
              >
                {active ? (
                  <>
                    <Loader2 className="h-3 w-3 animate-spin" />
                    Defrosting
                  </>
                ) : (
                  <>
                    <Play className="h-3 w-3" />
                    Start
                  </>
                )}
              </button>
            </div>
          )
        })}
      </div>

      <p className="mt-3 text-center text-[9px] text-slate-500">
        Recording continues during defrost. Automatic defrost events are annotated on the trend
        chart.
      </p>
    </Modal>
  )
}
