import { Fan, Snowflake, Target } from 'lucide-react'

export default function CoilCard({ coil, limits, setpointValue, defrosting }) {
  const isSetpoint = coil.isSetpoint
  const belowMin = !isSetpoint && coil.temp < limits.min
  const aboveMax = !isSetpoint && coil.temp > limits.max
  const outOfRange = belowMin || aboveMax
  const trend = Number.isFinite(coil.trend) ? coil.trend : 0

  return (
    <article
      className={`group relative overflow-hidden rounded-xl border bg-slate-50/80 p-3 transition ${
        outOfRange
          ? 'border-amber-200 hover:border-amber-300'
          : 'border-slate-200 hover:border-sky-300 hover:shadow-md'
      }`}
    >
      <div className="flex items-center gap-3">
        <div
          className={`relative grid h-14 w-14 shrink-0 place-items-center rounded-xl border shadow-inner transition ${
            defrosting
              ? 'border-sky-400/50 bg-sky-500/10'
              : 'border-sky-800 bg-sky-950'
          }`}
        >
          {isSetpoint ? (
            <Target className="h-7 w-7 text-sky-400" strokeWidth={1.6} />
          ) : (
            <Fan
              className={`h-7 w-7 ${
                defrosting
                  ? 'animate-fan-spin-slow text-sky-500'
                  : 'animate-fan-spin text-sky-400'
              }`}
              strokeWidth={1.6}
            />
          )}
          <span
            className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-slate-50 ${
              isSetpoint
                ? 'bg-emerald-500'
                : defrosting
                  ? 'animate-pulse bg-sky-400'
                  : outOfRange
                    ? 'bg-amber-400'
                    : 'bg-emerald-500'
            }`}
          />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <p className="text-[9px] font-semibold uppercase tracking-wider text-slate-500">
              {isSetpoint ? 'Setpoint' : 'Coil ID'}:{' '}
              <span className="text-slate-800">{coil.index}</span>
            </p>
            <span
              className={`inline-flex shrink-0 items-center gap-0.5 font-mono text-[9px] font-bold ${
                trend > 0 ? 'text-rose-500' : 'text-emerald-600'
              }`}
              title="Change over the last hour"
            >
              {trend > 0 ? '▲' : '▼'} {Math.abs(trend).toFixed(2)}°
            </span>
          </div>

          <p className="mt-0.5 flex flex-wrap items-baseline gap-x-1 text-[11px] font-bold leading-tight text-sky-900 md:text-[10px] xl:text-[11px]">
            {isSetpoint ? 'Set point:' : 'Value:'}
            <span className="whitespace-nowrap font-mono text-[16px] tabular-nums text-sky-600 md:text-[14px] xl:text-lg">
              {coil.temp.toFixed(2)} {coil.unit || '°C'}
            </span>
          </p>

          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            {isSetpoint ? (
              <span className="rounded-full bg-sky-100 px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wide text-sky-700">
                Target
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-[9px] font-medium text-emerald-600">
                Recording :
                <span className="rounded-full bg-emerald-100 px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wide text-emerald-700">
                  Active
                </span>
              </span>
            )}
            {!isSetpoint && defrosting && (
              <span className="inline-flex items-center gap-0.5 rounded-full bg-sky-100 px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wide text-sky-700">
                <Snowflake className="h-2.5 w-2.5" />
                Defrost
              </span>
            )}
            {!isSetpoint && !defrosting && outOfRange && (
              <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wide text-amber-700">
                {belowMin ? 'Below min' : 'Above max'}
              </span>
            )}
            {!isSetpoint && Number.isFinite(setpointValue) && (
              <span className="ml-auto font-mono text-[8px] font-medium text-slate-400">
                {setpointValue.toFixed(1)}°
              </span>
            )}
          </div>
        </div>
      </div>
    </article>
  )
}
