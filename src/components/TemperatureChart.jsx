import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertCircle,
  Loader2,
  Shuffle,
  Save,
  Undo2,
  X,
} from 'lucide-react'
import {
  formatAxisLabel,
  formatTooltipTime,
  parseLocalInput,
  toLocalInput,
} from '../lib/format'
import {
  getDefrostRange,
  getNormalRange,
  simulateTemperatureRange,
} from '../lib/temperatureSimulation'

const VIEW_WIDTH = 1000
const VIEW_HEIGHT = 300
const X_TICK_COUNT = 5
const EMPTY_SIMULATION_CONFIG = Object.freeze({})

function niceStep(raw) {
  const exponent = Math.floor(Math.log10(raw))
  const fraction = raw / 10 ** exponent
  let nice
  if (fraction <= 1) nice = 1
  else if (fraction <= 2) nice = 2
  else if (fraction <= 2.5) nice = 2.5
  else if (fraction <= 5) nice = 5
  else nice = 10
  return nice * 10 ** exponent
}

export default function TemperatureChart({
  data,
  dataError,
  visibleSeries,
  onToggleSeries,
  showGrid,
  showDefrost,
  loading,
  timeError,
  canEdit = false,
  editMode = false,
  pendingEdits = [],
  saving = false,
  saveProgress = null,
  coilSimulationConfigs = {},
  simulationSettingsLoading = false,
  simulationSettingsError = '',
  onStageEdit,
  onUndo,
  onCancel,
  onSave,
}) {
  const plotRef = useRef(null)
  const dragRef = useRef(null)
  const [hover, setHover] = useState(null)
  const [selectedSeriesId, setSelectedSeriesId] = useState('')
  const [editTarget, setEditTarget] = useState('temperature')
  const [reason, setReason] = useState('')
  const [dragPreview, setDragPreview] = useState(null)
  const [brush, setBrush] = useState(null)
  const [selectedRange, setSelectedRange] = useState(null)
  const [bulkOperation, setBulkOperation] = useState('offset')
  const [bulkValue, setBulkValue] = useState('0.5')
  const [pointPopover, setPointPopover] = useState(null)
  const [pointValue, setPointValue] = useState('')
  const [rangeFrom, setRangeFrom] = useState('')
  const [rangeTo, setRangeTo] = useState('')
  const [normalLow, setNormalLow] = useState('')
  const [normalHigh, setNormalHigh] = useState('')
  const [normalRangeCustomized, setNormalRangeCustomized] = useState(false)
  const [defrostLow, setDefrostLow] = useState('')
  const [defrostHigh, setDefrostHigh] = useState('')
  const [defrostRangeCustomized, setDefrostRangeCustomized] = useState(false)
  const [useDefrost, setUseDefrost] = useState(false)
  const [maxStep, setMaxStep] = useState('5.5')
  const [defrostJitter, setDefrostJitter] = useState('1.2')
  const [decimals, setDecimals] = useState('1')
  const [randomStatus, setRandomStatus] = useState('')

  const editableSeries = (data?.series ?? []).filter((series) =>
    editTarget === 'setpoint' ? series.isSetpoint : !series.isSetpoint,
  )
  const selectedSeries =
    editableSeries.find((series) => series.id === selectedSeriesId) ?? editableSeries[0]
  const simulationConfig =
    coilSimulationConfigs[selectedSeries?.coil] ?? EMPTY_SIMULATION_CONFIG
  const defrostTimes = Array.isArray(simulationConfig.defrost?.defrost_times)
    ? simulationConfig.defrost.defrost_times.filter(Boolean)
    : []
  const pointCount = data?.times.length ?? 0
  const hasSetpointSeries = (data?.series ?? []).some((series) => series.isSetpoint)

  useEffect(() => {
    if (!editableSeries.some((series) => series.id === selectedSeriesId)) {
      setSelectedSeriesId(editableSeries[0]?.id ?? '')
    }
  }, [data, editTarget, selectedSeriesId])

  useEffect(() => {
    if (!hasSetpointSeries && editTarget === 'setpoint') {
      setEditTarget('temperature')
    }
  }, [hasSetpointSeries, editTarget])

  useEffect(() => {
    if (!data || pointCount === 0) return
    setRangeFrom(toLocalInput(data.times[0]))
    setRangeTo(toLocalInput(data.times[pointCount - 1]))
  }, [data?.times[0], data?.times[pointCount - 1]])

  useEffect(() => {
    if (!selectedSeries) return
    const rawNum = selectedSeries.values.find(Number.isFinite) ?? 0
    const normal = getNormalRange(
      rawNum,
      simulationConfig.setpoint,
      simulationConfig.defrost,
    )
    const defrost = getDefrostRange(
      normal.high,
      simulationConfig.setpoint,
      simulationConfig.defrost,
    )
    setNormalLow(String(normal.low))
    setNormalHigh(String(normal.high))
    setNormalRangeCustomized(false)
    setDefrostLow(String(defrost.low))
    setDefrostHigh(String(defrost.high))
    setDefrostRangeCustomized(false)
    setUseDefrost(simulationConfig.defrost?.enabled === true)
    setMaxStep('5.5')
    setDefrostJitter('1.2')
    setDecimals('1')
    setRandomStatus('')
  }, [selectedSeries?.id, simulationConfig])

  useEffect(() => {
    setEditTarget('temperature')
    setPointPopover(null)
    setSelectedRange(null)
    setBrush(null)
    setReason('')
    setRandomStatus('')
  }, [editMode])

  const pendingEditByPoint = useMemo(
    () =>
      new Map(
        pendingEdits.map((edit) => [
          `${edit.coilNo}::${edit.id || edit.timestamp}`,
          edit,
        ]),
      ),
    [pendingEdits],
  )

  const domain = useMemo(() => {
    if (!data) return null
    const values = []
    data.series.forEach((series) => {
      if (
        visibleSeries[series.id] ||
        (editMode && series.id === selectedSeries?.id)
      ) {
        values.push(...series.values)
      }
    })
    if (values.length === 0) return null

    let min = Math.min(...values)
    let max = Math.max(...values)
    const padding = Math.max(max - min, 1.5) * 0.14
    min -= padding
    max += padding

    const step = niceStep((max - min) / 4)
    min = Math.floor(min / step) * step
    max = Math.ceil(max / step) * step

    const ticks = []
    for (let value = min; value <= max + step / 2; value += step) {
      ticks.push(Number(value.toFixed(4)))
    }

    return { min, max, ticks, step }
  }, [data, visibleSeries, editMode, selectedSeries?.id])

  const timeRange = useMemo(() => {
    if (!data || pointCount === 0) return null
    const from = parseLocalInput(rangeFrom)?.getTime()
    const to = parseLocalInput(rangeTo)?.getTime()
    if (!Number.isFinite(from) || !Number.isFinite(to) || from > to) return null
    const first = data.times.findIndex((timestamp) => timestamp >= from)
    let last = -1
    for (let index = data.times.length - 1; index >= 0; index -= 1) {
      if (data.times[index] <= to) {
        last = index
        break
      }
    }
    if (first < 0 || last < first) return null
    return { from: first, to: last }
  }, [data, pointCount, rangeFrom, rangeTo])
  const activeRange = selectedRange ?? timeRange

  const xTicks = useMemo(() => {
    if (!data || pointCount < 2) return []
    return Array.from({ length: X_TICK_COUNT }, (_, index) => {
      const pointIndex = Math.round((index * (pointCount - 1)) / (X_TICK_COUNT - 1))
      return {
        index: pointIndex,
        label: formatAxisLabel(data.times[pointIndex], data.span),
        pct: (pointIndex / (pointCount - 1)) * 100,
      }
    })
  }, [data, pointCount])

  const paths = useMemo(() => {
    if (!data || !domain || pointCount < 2) return []
    return data.series
      .filter(
        (series) =>
          visibleSeries[series.id] ||
          (editMode && series.id === selectedSeries?.id),
      )
      .map((series) => {
        const points = series.values.map((value, index) => {
          const x = (index / (pointCount - 1)) * VIEW_WIDTH
          const y = ((domain.max - value) / (domain.max - domain.min)) * VIEW_HEIGHT
          return `${x.toFixed(2)},${y.toFixed(2)}`
        })
        return { ...series, d: `M${points.join('L')}` }
      })
  }, [data, domain, pointCount, visibleSeries, editMode, selectedSeries?.id])

  const defrostBands = useMemo(() => {
    if (!data || !showDefrost) return []
    return data.defrosts.map((event, index) => {
      const left = ((event.start - data.start) / data.span) * 100
      const width = ((event.end - event.start) / data.span) * 100
      return {
        key: index,
        left: Math.min(Math.max(left, 0), 100),
        width: Math.max(width, 0.35),
      }
    })
  }, [data, showDefrost])

  const yPct = (value) =>
    domain ? ((domain.max - value) / (domain.max - domain.min)) * 100 : 0

  const getPointerPosition = (event) => {
    if (!data || !domain || pointCount < 1 || !plotRef.current) return
    const rect = plotRef.current.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return
    const x = Math.min(Math.max(event.clientX - rect.left, 0), rect.width)
    const y = Math.min(Math.max(event.clientY - rect.top, 0), rect.height)
    return {
      index: pointCount === 1
        ? 0
        : Math.round((x / rect.width) * (pointCount - 1)),
      x,
      y,
      width: rect.width,
      height: rect.height,
    }
  }

  const getValueFromY = (y, height) =>
    Number((domain.max - (y / height) * (domain.max - domain.min)).toFixed(1))

  const handlePointerMove = (event) => {
    const position = getPointerPosition(event)
    if (!position) return

    if (dragRef.current?.type === 'point') {
      const value = getValueFromY(position.y, position.height)
      setDragPreview({ ...position, value })
      return
    }
    if (dragRef.current?.type === 'range') {
      setBrush((current) => current && { ...current, end: position.index })
      return
    }
    setHover(position)
  }

  const handlePointerDown = (event) => {
    if (!editMode || !selectedSeries || loading || saving) return
    const position = getPointerPosition(event)
    if (!position) return
    const pointIndex = event.target.dataset?.pointIndex

    event.preventDefault()
    setPointPopover(null)
    if (pointIndex !== undefined) {
      const index = Number(pointIndex)
      dragRef.current = {
        type: 'point',
        index,
        startY: event.clientY,
        value: selectedSeries.values[index],
      }
      setDragPreview({ ...position, value: selectedSeries.values[index] })
    } else {
      dragRef.current = { type: 'range', start: position.index }
      setBrush({ start: position.index, end: position.index })
    }
    plotRef.current?.setPointerCapture?.(event.pointerId)
  }

  const handlePointerUp = (event) => {
    const activeDrag = dragRef.current
    const position = getPointerPosition(event)
    dragRef.current = null
    if (!activeDrag || !position) return

    if (activeDrag.type === 'point') {
      const value = dragPreview?.value ?? activeDrag.value
      if (Math.abs(event.clientY - activeDrag.startY) >= 3) {
        onStageEdit?.({ coilNo: selectedSeries.coil, index: activeDrag.index, newValue: value })
      } else {
        setPointValue(String(selectedSeries.values[activeDrag.index]))
        setPointPopover({
          index: activeDrag.index,
          x: (activeDrag.index / (pointCount - 1)) * 100,
          y: yPct(selectedSeries.values[activeDrag.index]),
        })
      }
      setDragPreview(null)
      return
    }

    const from = Math.min(activeDrag.start, position.index)
    const to = Math.max(activeDrag.start, position.index)
    setBrush(null)
    setSelectedRange({ from, to })
    setRangeFrom(toLocalInput(data.times[from]))
    setRangeTo(toLocalInput(data.times[to]))
  }

  const handleBulkApply = () => {
    if (
      !activeRange ||
      !selectedSeries ||
      saving ||
      (bulkOperation !== 'interpolate' && bulkValue.trim() === '')
    ) {
      return
    }
    const fromValue = selectedSeries.values[activeRange.from]
    const toValue = selectedSeries.values[activeRange.to]
    const amount = Number(bulkValue)

    for (let index = activeRange.from; index <= activeRange.to; index += 1) {
      let newValue
      if (bulkOperation === 'fixed') {
        newValue = amount
      } else if (bulkOperation === 'interpolate') {
        const ratio =
          activeRange.to === activeRange.from
            ? 0
            : (index - activeRange.from) / (activeRange.to - activeRange.from)
        newValue = fromValue + (toValue - fromValue) * ratio
      } else {
        newValue = selectedSeries.values[index] + amount
      }
      onStageEdit?.({
        coilNo: selectedSeries.coil,
        index,
        newValue: Number(newValue.toFixed(2)),
      })
    }
    setSelectedRange(null)
  }

  const handleRandomize = () => {
    if (simulationSettingsLoading) return
    if (!data || !selectedSeries || !activeRange) {
      setRandomStatus('Select a valid time range before randomizing.')
      return
    }

    const parsedNormalLow = Number(normalLow)
    const parsedNormalHigh = Number(normalHigh)
    const parsedDefrostLow = Number(defrostLow)
    const parsedDefrostHigh = Number(defrostHigh)
    const parsedMaxStep = Number(maxStep)
    const parsedDefrostJitter = Number(defrostJitter)
    const parsedDecimals = Number(decimals)
    if (
      (normalRangeCustomized &&
        (normalLow.trim() === '' ||
          normalHigh.trim() === '' ||
          !Number.isFinite(parsedNormalLow) ||
          !Number.isFinite(parsedNormalHigh))) ||
      (defrostRangeCustomized &&
        (defrostLow.trim() === '' ||
          defrostHigh.trim() === '' ||
          !Number.isFinite(parsedDefrostLow) ||
          !Number.isFinite(parsedDefrostHigh))) ||
      maxStep.trim() === '' ||
      defrostJitter.trim() === '' ||
      decimals.trim() === '' ||
      !Number.isFinite(parsedMaxStep) ||
      parsedMaxStep < 0 ||
      parsedMaxStep > 250 ||
      !Number.isFinite(parsedDefrostJitter) ||
      parsedDefrostJitter < 0 ||
      parsedDefrostJitter > 250 ||
      !Number.isInteger(parsedDecimals) ||
      parsedDecimals < 0 ||
      parsedDecimals > 6
    ) {
      setRandomStatus('Check the temperature ranges, MAX_STEP, DEFROST_JITTER, and DECIMALS.')
      return
    }

    const generatedEdits = simulateTemperatureRange({
      values: selectedSeries.values,
      times: data.times,
      from: activeRange.from,
      to: activeRange.to,
      setpoint: simulationConfig.setpoint,
      defrostSettings: simulationConfig.defrost,
      normalRangeOverride: normalRangeCustomized
        ? { low: parsedNormalLow, high: parsedNormalHigh }
        : null,
      defrostRangeOverride: defrostRangeCustomized
        ? { low: parsedDefrostLow, high: parsedDefrostHigh }
        : null,
      useDefrost,
      maxStep: parsedMaxStep,
      defrostJitter: parsedDefrostJitter,
      decimals: parsedDecimals,
    })
    generatedEdits.forEach(({ index, newValue }) =>
      onStageEdit?.({ coilNo: selectedSeries.coil, index, newValue }),
    )
    setRandomStatus(
      `Preview generated for ${generatedEdits.length} point${generatedEdits.length === 1 ? '' : 's'}. Re-roll to simulate again.`,
    )
  }

  const hoverValid = Boolean(hover && data && domain && hover.index < pointCount)
  const tipHalf = hover ? Math.min(96, hover.width / 2) : 0
  const tooltipLeft = hover
    ? Math.min(Math.max(hover.x, tipHalf), Math.max(hover.width - tipHalf, tipHalf))
    : 0

  if (timeError) {
    return (
      <div className="grid h-full min-h-[320px] place-items-center rounded-xl border border-slate-200 bg-slate-50/60 px-6 text-center">
        <div>
          <div className="mx-auto grid h-10 w-10 place-items-center rounded-full bg-rose-50 text-rose-500 ring-1 ring-rose-100">
            <AlertCircle className="h-5 w-5" />
          </div>
          <p className="mt-2.5 text-xs font-semibold text-slate-600">
            Telemetry range unavailable
          </p>
          <p className="mt-1 max-w-xs text-[11px] leading-relaxed text-slate-400">{timeError}</p>
        </div>

      </div>
    )
  }

  if (!data) {
    const title = loading
      ? 'Loading telemetry'
      : dataError
        ? 'Telemetry unavailable'
        : 'No telemetry data available'
    const description = loading
      ? 'Requesting sensor readings from the server.'
      : dataError || 'No readings match this room and time range.'

    return (
      <div
        role={loading ? 'status' : 'alert'}
        className="grid h-full min-h-[320px] place-items-center rounded-xl border border-slate-200 bg-slate-50/60 px-6 text-center"
      >
        <div>
          <div className="mx-auto grid h-10 w-10 place-items-center rounded-full bg-sky-50 text-sky-500 ring-1 ring-sky-100">
            {loading ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              <AlertCircle className="h-5 w-5" />
            )}
          </div>
          <p className="mt-2.5 text-xs font-semibold text-slate-600">{title}</p>
          <p className="mt-1 max-w-xs text-[11px] leading-relaxed text-slate-400">{description}</p>
        </div>
      </div>
    )
  }

  const latest = data.series.map((series) => ({
    ...series,
    current: series.values[series.values.length - 1],
  }))

  return (
    <div className="relative flex h-full min-h-[320px] flex-col rounded-xl border border-slate-200/80 bg-gradient-to-b from-slate-50/70 via-white to-white p-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] sm:p-4">
      {canEdit && editMode && (
        <div className="mb-2 rounded-xl border border-amber-300 bg-amber-50 p-2.5 text-slate-700">
          <div className="flex flex-wrap items-end gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-200 px-2 py-1 text-[9px] font-bold uppercase tracking-wide text-amber-900">
              EDIT MODE
            </span>
            <div className="inline-flex rounded-lg border border-amber-300 bg-white p-0.5">
              <button
                type="button"
                onClick={() => {
                  setEditTarget('temperature')
                  setPointPopover(null)
                  setSelectedRange(null)
                }}
                aria-pressed={editTarget === 'temperature'}
                className={`h-6 rounded-md px-2 text-[9px] font-semibold transition ${
                  editTarget === 'temperature'
                    ? 'bg-amber-300 text-amber-950'
                    : 'text-slate-600 hover:bg-amber-50'
                }`}
              >
                Edit Temperature
              </button>
              {hasSetpointSeries && (
                <button
                  type="button"
                  onClick={() => {
                    setEditTarget('setpoint')
                    setPointPopover(null)
                    setSelectedRange(null)
                  }}
                  aria-pressed={editTarget === 'setpoint'}
                  className={`h-6 rounded-md px-2 text-[9px] font-semibold transition ${
                    editTarget === 'setpoint'
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-600 hover:bg-emerald-50'
                  }`}
                >
                  Edit Setpoint
                </button>
              )}
            </div>
            <label className="text-[9px] font-semibold">
              Series / Coil
              <select
                value={selectedSeries?.id ?? ''}
                onChange={(event) => {
                  setSelectedSeriesId(event.target.value)
                  setPointPopover(null)
                  setSelectedRange(null)
                }}
                className="ml-1 h-7 rounded border border-amber-200 bg-white px-2 text-[10px]"
              >
                {editableSeries.length === 0 && (
                  <option value="">No {editTarget === 'setpoint' ? 'setpoint' : 'temperature'} series</option>
                )}
                {editableSeries.map((series) => (
                  <option key={series.id} value={series.id}>
                    {series.name} · Coil {series.coil}
                  </option>
                ))}
              </select>
            </label>
            <label className="min-w-[140px] flex-1 text-[9px] font-semibold">
              Reason (optional)
              <input
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                maxLength={500}
                placeholder="Reason for correction"
                className="mt-0.5 h-7 w-full rounded border border-amber-200 bg-white px-2 text-[10px] font-normal"
              />
            </label>
            <button
              type="button"
              onClick={onUndo}
              disabled={pendingEdits.length === 0 || saving}
              className="inline-flex h-7 items-center gap-1 rounded border border-amber-300 bg-white px-2 text-[9px] font-semibold disabled:opacity-40"
            >
              <Undo2 className="h-3 w-3" />
              Undo
            </button>
            <button
              type="button"
              onClick={onCancel}
              disabled={saving}
              className="inline-flex h-7 items-center gap-1 rounded border border-slate-300 bg-white px-2 text-[9px] font-semibold"
            >
              <X className="h-3 w-3" />
              Cancel
            </button>
            <button
              type="button"
              onClick={() => onSave?.(reason)}
              disabled={pendingEdits.length === 0 || loading || saving}
              className="inline-flex h-7 items-center gap-1 rounded bg-emerald-600 px-2.5 text-[9px] font-bold text-white disabled:cursor-not-allowed disabled:opacity-40"
            >
              {saving ? <Loader2 className="h-3 w-3 animate-spin" /> : <Save className="h-3 w-3" />}
              {saving && saveProgress
                ? `Saving batch ${saveProgress.current}/${saveProgress.total}…`
                : `Save Changes (${pendingEdits.length})`}
            </button>
          </div>
          {selectedSeries && (
            <div className="mt-2 flex flex-wrap items-end gap-2 border-t border-amber-200 pt-2">
              {activeRange && (
                <span className="text-[9px] font-semibold text-violet-800">
                  Selected {formatTooltipTime(data.times[activeRange.from])} – {formatTooltipTime(data.times[activeRange.to])} ({activeRange.to - activeRange.from + 1} points)
                </span>
              )}
              <label className="text-[9px] font-semibold">
                From
                <input
                  type="datetime-local"
                  value={rangeFrom}
                  onChange={(event) => {
                    setRangeFrom(event.target.value)
                    setSelectedRange(null)
                  }}
                  className="ml-1 h-7 rounded border border-amber-200 bg-white px-1.5 text-[9px]"
                />
              </label>
              <label className="text-[9px] font-semibold">
                To
                <input
                  type="datetime-local"
                  value={rangeTo}
                  onChange={(event) => {
                    setRangeTo(event.target.value)
                    setSelectedRange(null)
                  }}
                  className="ml-1 h-7 rounded border border-amber-200 bg-white px-1.5 text-[9px]"
                />
              </label>
              <button
                type="button"
                onClick={() => {
                  setSelectedRange(null)
                  setRangeFrom('')
                  setRangeTo('')
                }}
                disabled={saving}
                className="h-7 rounded border border-amber-300 px-2 text-[9px] disabled:opacity-40"
              >
                Clear range
              </button>
            </div>
          )}
          {selectedSeries && editTarget !== 'setpoint' && (
            <div className="mt-2 rounded-lg border border-sky-200 bg-sky-50/80 p-2">
              <div className="flex flex-wrap items-end gap-2">
                <span className="inline-flex h-7 items-center gap-1 rounded bg-sky-100 px-2 text-[9px] font-bold uppercase text-sky-900">
                  <Shuffle className="h-3 w-3" />
                  Simulate / Randomize Temp
                </span>
                <label className="text-[9px] font-semibold">
                  Normal Low °C
                  <input
                    type="number"
                    step="0.1"
                    value={normalLow}
                    onChange={(event) => {
                      setNormalLow(event.target.value)
                      setNormalRangeCustomized(true)
                    }}
                    disabled={saving}
                    className="ml-1 h-7 w-20 rounded border border-sky-200 bg-white px-2 font-mono text-[10px]"
                  />
                </label>
                <label className="text-[9px] font-semibold">
                  Normal High °C
                  <input
                    type="number"
                    step="0.1"
                    value={normalHigh}
                    onChange={(event) => {
                      setNormalHigh(event.target.value)
                      setNormalRangeCustomized(true)
                      setDefrostRangeCustomized(false)
                      const nextNormalHigh = Number(event.target.value)
                      if (Number.isFinite(nextNormalHigh)) {
                        const range = getDefrostRange(
                          nextNormalHigh,
                          simulationConfig.setpoint,
                          simulationConfig.defrost,
                        )
                        setDefrostLow(String(range.low))
                        setDefrostHigh(String(range.high))
                      }
                    }}
                    disabled={saving}
                    className="ml-1 h-7 w-20 rounded border border-sky-200 bg-white px-2 font-mono text-[10px]"
                  />
                </label>
                <label className="text-[9px] font-semibold">
                  Defrost Low °C
                  <input
                    type="number"
                    step="0.1"
                    value={defrostLow}
                    onChange={(event) => {
                      setDefrostLow(event.target.value)
                      setDefrostRangeCustomized(true)
                    }}
                    disabled={saving}
                    className="ml-1 h-7 w-20 rounded border border-sky-200 bg-white px-2 font-mono text-[10px]"
                  />
                </label>
                <label className="text-[9px] font-semibold">
                  Defrost High °C
                  <input
                    type="number"
                    step="0.1"
                    value={defrostHigh}
                    onChange={(event) => {
                      setDefrostHigh(event.target.value)
                      setDefrostRangeCustomized(true)
                    }}
                    disabled={saving}
                    className="ml-1 h-7 w-20 rounded border border-sky-200 bg-white px-2 font-mono text-[10px]"
                  />
                </label>
                <label className="text-[9px] font-semibold">
                  MAX_STEP °C
                  <input
                    type="number"
                    min="0"
                    max="250"
                    step="0.1"
                    value={maxStep}
                    onChange={(event) => setMaxStep(event.target.value)}
                    disabled={saving}
                    className="ml-1 h-7 w-20 rounded border border-sky-200 bg-white px-2 font-mono text-[10px]"
                  />
                </label>
                <label className="text-[9px] font-semibold">
                  DEFROST_JITTER °C
                  <input
                    type="number"
                    min="0"
                    max="250"
                    step="0.1"
                    value={defrostJitter}
                    onChange={(event) => setDefrostJitter(event.target.value)}
                    disabled={saving}
                    className="ml-1 h-7 w-20 rounded border border-sky-200 bg-white px-2 font-mono text-[10px]"
                  />
                </label>
                <label className="text-[9px] font-semibold">
                  DECIMALS
                  <input
                    type="number"
                    min="0"
                    max="6"
                    step="1"
                    value={decimals}
                    onChange={(event) => setDecimals(event.target.value)}
                    disabled={saving}
                    className="ml-1 h-7 w-14 rounded border border-sky-200 bg-white px-2 font-mono text-[10px]"
                  />
                </label>
                <label className="inline-flex h-7 items-center gap-1.5 rounded border border-sky-200 bg-white px-2 text-[9px] font-semibold">
                  <input
                    type="checkbox"
                    checked={useDefrost}
                    onChange={(event) => setUseDefrost(event.target.checked)}
                    disabled={saving || !Array.isArray(simulationConfig.defrost?.defrost_times)}
                    className="accent-sky-700"
                  />
                  Use Defrost Schedule
                </label>
                <button
                  type="button"
                  onClick={handleRandomize}
                  disabled={saving || simulationSettingsLoading || !activeRange}
                  className="inline-flex h-7 items-center gap-1 rounded bg-sky-700 px-2.5 text-[9px] font-bold text-white hover:bg-sky-600 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Shuffle className="h-3 w-3" />
                  Simulate / Re-roll
                </button>
              </div>
              <p className="mt-1 text-[9px] text-sky-800">
                {simulationSettingsLoading
                  ? 'Loading room setpoints and defrost schedule…'
                  : simulationConfig.defrost
                    ? `Defrost schedule: ${simulationConfig.defrost.enabled ? 'enabled' : 'disabled'} · ${simulationConfig.defrost.duration ?? 0} min · ${defrostTimes.join(', ') || 'no times'}`
                    : 'No saved defrost schedule for this coil; normal range uses room setpoints, defrost limits, or raw temperature ±3°C.'}
              </p>
              <p
                role={randomStatus.startsWith('Check') || randomStatus.startsWith('Select') ? 'alert' : 'status'}
                className={`mt-1 text-[9px] ${
                  randomStatus.startsWith('Check') || randomStatus.startsWith('Select')
                    ? 'text-rose-700'
                    : 'text-sky-800'
                }`}
              >
                {randomStatus ||
                  `Randomizing ${selectedSeries.name} · Coil ${selectedSeries.coil} within the selected time range.`}
              </p>
              {simulationSettingsError && (
                <p role="status" className="mt-1 text-[9px] text-amber-800">
                  Simulation settings could not be loaded completely: {simulationSettingsError}
                </p>
              )}
            </div>
          )}
          {activeRange && selectedSeries && (
            <div className="mt-2 flex flex-wrap items-end gap-2 border-t border-amber-200 pt-2">
              <span className="text-[9px] font-semibold text-violet-800">
                Bulk edit selected range
              </span>
              <select
                value={bulkOperation}
                onChange={(event) => setBulkOperation(event.target.value)}
                className="h-7 rounded border border-amber-200 bg-white px-2 text-[9px]"
              >
                <option value="offset">Offset (+/- °C)</option>
                <option value="fixed">Set fixed value</option>
                <option value="interpolate">Linear interpolate</option>
              </select>
              {bulkOperation !== 'interpolate' && (
                <input
                  type="number"
                  step="0.1"
                  value={bulkValue}
                  onChange={(event) => setBulkValue(event.target.value)}
                  aria-label="Bulk edit temperature value"
                  className="h-7 w-24 rounded border border-amber-200 bg-white px-2 font-mono text-[10px]"
                />
              )}
              <button
                type="button"
                onClick={handleBulkApply}
                disabled={
                  saving ||
                  (bulkOperation !== 'interpolate' &&
                  (bulkValue.trim() === '' || !Number.isFinite(Number(bulkValue))))
                }
                className="h-7 rounded bg-violet-600 px-2.5 text-[9px] font-semibold text-white disabled:opacity-40"
              >
                Apply to range
              </button>
            </div>
          )}
          <p className="mt-1.5 text-[9px] text-amber-900/80">
            Click or vertically drag a highlighted point. Drag across the plot background to select a time range.
          </p>
        </div>
      )}
      <div className="flex min-h-0 flex-1 gap-2">
        {/* Y axis labels */}
        <div className="w-8 shrink-0">
          <div className="h-4" />
          <div className="relative" style={{ height: 'calc(100% - 2.5rem)' }}>
            {domain &&
              domain.ticks.map((tick) => (
                <span
                  key={tick}
                  className="absolute right-1.5 -translate-y-1/2 font-mono text-[9px] tabular-nums text-slate-400"
                  style={{ top: `${yPct(tick)}%` }}
                >
                  {Number.isInteger(tick) ? tick.toFixed(0) : tick.toFixed(1)}°
                </span>
              ))}
          </div>
          <div className="h-6" />
        </div>

        {/* Plot */}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <div className="flex h-4 shrink-0 items-end justify-end pb-1">
            <span className="text-[8px] font-semibold uppercase tracking-wider text-slate-400">
              °C
            </span>
          </div>

          <div
            ref={plotRef}
            onPointerMove={handlePointerMove}
            onPointerDown={handlePointerDown}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onPointerLeave={() => {
              if (!dragRef.current) setHover(null)
            }}
            className={`relative min-h-[220px] flex-1 select-none border-b border-l border-slate-300/80 ${
              editMode ? 'touch-none cursor-crosshair' : 'touch-pan-y'
            }`}
          >
            {/* Grid */}
            {showGrid &&
              domain &&
              domain.ticks.map((tick) => (
                <div
                  key={`h-${tick}`}
                  className="pointer-events-none absolute inset-x-0 border-t border-dashed border-slate-200/80"
                  style={{ top: `${yPct(tick)}%` }}
                />
              ))}
            {showGrid &&
              xTicks.map((tick, index) => (
                <div
                  key={`v-${index}`}
                  className="pointer-events-none absolute inset-y-0 border-l border-slate-100"
                  style={{ left: `${tick.pct}%` }}
                />
              ))}

            {/* Defrost shading */}
            {defrostBands.map((band) => (
              <div
                key={band.key}
                title="Defrost cycle"
                className="pointer-events-none absolute inset-y-0 border-x border-sky-300/30 bg-sky-400/[0.07]"
                style={{ left: `${band.left}%`, width: `${band.width}%` }}
              />
            ))}

            {data.series.flatMap((series) =>
              series.pointMetadata?.map((metadata, index) => {
                const pending = pendingEditByPoint.get(
                  `${series.coil}::${metadata.id || metadata.timestamp}`,
                )
                const isSelectedEditableSeries =
                  editMode && selectedSeries?.id === series.id
                if (!pending && !isSelectedEditableSeries) return null

                return (
                  <span
                    key={`point-${series.id}-${index}`}
                    data-point-index={isSelectedEditableSeries ? index : undefined}
                    title={
                      pending
                        ? `Pending: ${pending.newValue.toFixed(2)}°C`
                        : `Edit ${series.name} at ${formatTooltipTime(data.times[index])}`
                    }
                    className={`absolute z-[12] h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full ${
                      isSelectedEditableSeries
                        ? 'cursor-ns-resize border-2 shadow-sm'
                        : 'pointer-events-none border-2'
                    } ${
                      pending
                        ? 'border-fuchsia-700 bg-fuchsia-300'
                        : 'border-white'
                    }`}
                    style={{
                      left: `${(index / Math.max(pointCount - 1, 1)) * 100}%`,
                      top: `${yPct(
                        pending?.newValue ?? series.values[index],
                      )}%`,
                      backgroundColor: pending ? undefined : series.color,
                      opacity:
                        editMode && selectedSeries?.id !== series.id ? 0.2 : 1,
                      touchAction: 'none',
                    }}
                  />
                )
              }) ?? [],
            )}

            {brush && (
              <div
                className="pointer-events-none absolute inset-y-0 z-[11] border-x border-sky-500 bg-sky-400/20"
                style={{
                  left: `${(Math.min(brush.start, brush.end) / Math.max(pointCount - 1, 1)) * 100}%`,
                  width: `${(Math.abs(brush.end - brush.start) / Math.max(pointCount - 1, 1)) * 100}%`,
                }}
              />
            )}
            {activeRange && (
              <div
                className="pointer-events-none absolute inset-y-0 z-[11] border-x border-dashed border-violet-500 bg-violet-400/10"
                style={{
                  left: `${(activeRange.from / Math.max(pointCount - 1, 1)) * 100}%`,
                  width: `${((activeRange.to - activeRange.from) / Math.max(pointCount - 1, 1)) * 100}%`,
                }}
              />
            )}
            {dragPreview && (
              <>
                <span
                  className="pointer-events-none absolute z-[14] h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-sky-600 shadow"
                  style={{
                    left: `${(dragPreview.index / Math.max(pointCount - 1, 1)) * 100}%`,
                    top: `${yPct(dragPreview.value)}%`,
                  }}
                />
                <span
                  className="pointer-events-none absolute z-[15] rounded-md bg-slate-900 px-2 py-1 font-mono text-[10px] font-bold text-white shadow"
                  style={{
                    left: `${(dragPreview.index / Math.max(pointCount - 1, 1)) * 100}%`,
                    top: `${yPct(dragPreview.value)}%`,
                    transform: 'translate(8px, -120%)',
                  }}
                >
                  {dragPreview.value.toFixed(1)}°C
                </span>
              </>
            )}

            {/* Temperature paths */}
            <svg
              className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
              viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
              preserveAspectRatio="none"
              role="img"
              aria-label="Air temperature time-series chart"
            >
              <title>Air temperature history</title>
              <desc>
                Three room temperature sensors plotted across the selected time range. Click a
                legend item to toggle a sensor.
              </desc>
              {paths.map((path) => (
                <path
                  key={path.id}
                  d={path.d}
                  fill="none"
                  stroke={path.color}
                  strokeWidth="2.5"
                  opacity={
                    editMode && selectedSeries && path.id !== selectedSeries.id ? 0.18 : 1
                  }
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                />
              ))}
            </svg>

            {/* Latest reading dots */}
            {domain &&
              latest.map(
                (series) =>
                  visibleSeries[series.id] && (
                    <span
                      key={`latest-${series.id}`}
                      className="pointer-events-none absolute z-10 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-sm"
                      style={{
                        left: '100%',
                        top: `${yPct(series.current)}%`,
                        backgroundColor: series.color,
                      }}
                    />
                  ),
              )}

            {/* Hover crosshair */}
            {hoverValid && (
              <>
                <div
                  className="pointer-events-none absolute inset-y-0 z-10 w-px bg-slate-400/60"
                  style={{ left: `${(hover.index / (pointCount - 1)) * 100}%` }}
                />
                {latest.map(
                  (series) =>
                    visibleSeries[series.id] && (
                      <span
                        key={`hover-${series.id}`}
                        className="pointer-events-none absolute z-10 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow"
                        style={{
                          left: `${(hover.index / (pointCount - 1)) * 100}%`,
                          top: `${yPct(series.values[hover.index])}%`,
                          backgroundColor: series.color,
                        }}
                      />
                    ),
                )}
                <div
                  className="pointer-events-none absolute top-2 z-20 w-[192px] -translate-x-1/2 rounded-lg border border-slate-200 bg-white/95 p-2.5 shadow-xl backdrop-blur-sm"
                  style={{ left: tooltipLeft }}
                >
                  <p className="text-[9px] font-semibold uppercase tracking-wider text-slate-400">
                    {formatTooltipTime(data.times[hover.index])}
                  </p>
                  <div className="mt-1.5 space-y-1">
                    {latest
                      .filter((series) => visibleSeries[series.id])
                      .map((series) => (
                          (() => {
                            const metadata = series.pointMetadata?.[hover.index]
                            const pending = pendingEditByPoint.get(
                              `${series.coil}::${metadata?.id || metadata?.timestamp}`,
                            )
                            return (
                              <div
                                key={series.id}
                                className="flex flex-col gap-0.5 text-[10px]"
                              >
                                <div className="flex items-center justify-between gap-3">
                                  <span className="flex items-center gap-1.5 text-slate-500">
                                    <span
                                      className="h-1.5 w-1.5 rounded-full"
                                      style={{ backgroundColor: series.color }}
                                    />
                                    {series.name}
                                  </span>
                                  <span className="font-mono font-bold tabular-nums text-slate-700">
                                    {series.values[hover.index].toFixed(2)}°C
                                  </span>
                                </div>
                                {pending && (
                                  <span className="text-right font-semibold text-fuchsia-700">
                                    Pending save · {pending.newValue.toFixed(2)}°C
                                  </span>
                                )}
                              </div>
                            )
                          })()
                      ))}
                  </div>
                </div>
              </>
            )}

            {pointPopover && selectedSeries && editMode && (
              <div
                className="absolute z-30 w-56 -translate-x-1/2 rounded-lg border border-sky-200 bg-white p-2.5 shadow-xl"
                style={{
                  left: `${pointPopover.x}%`,
                  top: `${Math.min(Math.max(pointPopover.y, 8), 75)}%`,
                }}
                onPointerDown={(event) => event.stopPropagation()}
              >
                <p className="text-[9px] font-semibold text-slate-500">
                  {formatTooltipTime(data.times[pointPopover.index])}
                </p>
                <p className="mt-1 text-[10px] text-slate-700">
                  Original: {(selectedSeries.pointMetadata?.[pointPopover.index]?.oldValue ?? selectedSeries.values[pointPopover.index]).toFixed(2)}°C
                </p>
                <label className="mt-2 block text-[9px] font-semibold text-slate-500">
                  New value (°C)
                  <input
                      type="number"
                      step="0.01"
                      value={pointValue}
                      onChange={(event) => setPointValue(event.target.value)}
                      className="mt-1 h-7 w-full rounded border border-slate-200 px-2 font-mono text-[11px] text-slate-800 outline-none focus:border-sky-500"
                  />
                </label>
                <div className="mt-2 flex justify-end gap-1.5">
                  <button
                      type="button"
                      onClick={() => setPointPopover(null)}
                      className="rounded border border-slate-200 px-2 py-1 text-[9px] text-slate-600"
                  >
                      Cancel
                  </button>
                  <button
                      type="button"
                      onClick={() => {
                        const value = Number(pointValue)
                        if (pointValue.trim() !== '' && Number.isFinite(value)) {
                          onStageEdit?.({
                            coilNo: selectedSeries.coil,
                            index: pointPopover.index,
                            newValue: value,
                          })
                          setPointPopover(null)
                        }
                      }}
                      className="rounded bg-sky-600 px-2 py-1 text-[9px] font-semibold text-white"
                  >
                      Stage
                  </button>
                </div>
              </div>
            )}

            {/* Empty selection */}
            {!domain && (
              <div className="absolute inset-0 z-20 grid place-items-center bg-white/50 px-4 text-center backdrop-blur-[1px]">
                <p className="text-[11px] font-medium text-slate-400">
                  All sensors are hidden — click a sensor below to display it.
                </p>
              </div>
            )}

            {/* Loading */}
            {loading && (
              <div className="absolute inset-0 z-30 grid place-items-center rounded-sm bg-white/55 backdrop-blur-[1px]">
                <div className="flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[10px] font-semibold text-slate-500 shadow-sm">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-500" />
                  Syncing telemetry…
                </div>
              </div>
            )}
          </div>

          {/* X axis labels */}
          <div className="relative mt-2 h-4 shrink-0">
            {xTicks.map((tick, index) => (
              <span
                key={`${tick.index}-${index}`}
                className={`absolute whitespace-nowrap font-mono text-[9px] tabular-nums text-slate-400 ${
                  index % 2 === 1 ? 'hidden sm:block' : ''
                }`}
                style={{
                  left: `${tick.pct}%`,
                  transform:
                    index === 0
                      ? 'translateX(0)'
                      : index === xTicks.length - 1
                        ? 'translateX(-100%)'
                        : 'translateX(-50%)',
                }}
              >
                {tick.label}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Legend */}
      <div className="mt-3 grid shrink-0 grid-cols-3 gap-1 border-t border-slate-100 pt-2.5 sm:flex sm:flex-wrap sm:items-center sm:justify-center sm:gap-x-1 sm:gap-y-1.5">
        {latest.map((series) => {
          const active = visibleSeries[series.id]
          return (
            <button
              key={series.id}
              type="button"
              onClick={() => onToggleSeries(series.id)}
              aria-pressed={active}
              title={`${active ? 'Hide' : 'Show'} ${series.name}`}
              className={`group flex flex-col items-center gap-0.5 rounded-lg px-1 py-1.5 text-[10px] font-medium transition sm:flex-row sm:gap-2 sm:px-2.5 sm:py-1.5 sm:text-[11px] ${
                active
                  ? 'text-slate-700 hover:bg-slate-100'
                  : 'text-slate-400 hover:bg-slate-50'
              }`}
            >
              <span
                className={`h-1 w-5 rounded-full transition ${active ? '' : 'opacity-30'}`}
                style={{ backgroundColor: series.color }}
              />
              <span className="whitespace-nowrap text-center leading-tight">{series.name}</span>
              <span
                className={`font-mono text-[10px] font-bold tabular-nums sm:text-[11px] ${
                  active ? 'text-slate-800' : 'text-slate-400'
                }`}
              >
                {series.current.toFixed(2)}°C
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
