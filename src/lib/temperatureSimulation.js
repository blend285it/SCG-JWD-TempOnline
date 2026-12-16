function toFiniteNumber(value) {
  if (typeof value !== 'number' && (typeof value !== 'string' || value.trim() === '')) {
    return Number.NaN
  }
  return Number(value)
}

function getSortedRange(low, high) {
  return low <= high ? { low, high } : { low: high, high: low }
}

function getValidRange(low, high) {
  const parsedLow = toFiniteNumber(low)
  const parsedHigh = toFiniteNumber(high)
  if (!Number.isFinite(parsedLow) || !Number.isFinite(parsedHigh)) return null
  return getSortedRange(parsedLow, parsedHigh)
}

export function getNormalRange(rawNum, setpoint, defrostSettings, override) {
  const customRange = getValidRange(override?.low, override?.high)
  if (customRange) return customRange

  const setpointRange = getValidRange(setpoint?.min, setpoint?.max)
  if (setpointRange) return setpointRange

  const defrostRange = getValidRange(
    defrostSettings?.min_temp,
    defrostSettings?.max_temp,
  )
  if (defrostRange) return defrostRange

  return getSortedRange(rawNum - 3, rawNum + 3)
}

export function getDefrostRange(normalHigh, setpoint, defrostSettings, override) {
  const customRange = getValidRange(override?.low, override?.high)
  if (customRange) return customRange

  const defrostMin = toFiniteNumber(defrostSettings?.min_temp)
  const defrostMax = toFiniteNumber(defrostSettings?.max_temp)
  if (Number.isFinite(defrostMin) && defrostMin > normalHigh && defrostMax >= 8) {
    return getSortedRange(defrostMin, defrostMax)
  }

  const setpointDefrostMin = toFiniteNumber(setpoint?.defrostMin)
  const setpointDefrostMax = toFiniteNumber(setpoint?.defrostMax)
  if (
    Number.isFinite(setpointDefrostMax) &&
    setpointDefrostMax > normalHigh &&
    setpointDefrostMax >= 8
  ) {
    const low = Math.max(
      Number.isFinite(setpointDefrostMin) ? setpointDefrostMin : normalHigh + 4,
      normalHigh + 4,
    )
    return { low, high: Math.max(low + 4, setpointDefrostMax) }
  }

  const low = Math.max(8, normalHigh + 6)
  return { low, high: Math.max(15, normalHigh + 12) }
}

export function getDefrostState(defrostSettings, pointMinutes) {
  const duration = toFiniteNumber(defrostSettings?.duration)
  if (
    defrostSettings?.enabled !== true ||
    !Number.isFinite(duration) ||
    duration <= 0 ||
    !Array.isArray(defrostSettings.defrost_times)
  ) {
    return { active: false, progress: 0 }
  }

  for (const time of defrostSettings.defrost_times) {
    if (typeof time !== 'string') continue
    const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time)
    if (!match) continue

    const startMinutes = Number(match[1]) * 60 + Number(match[2])
    const elapsed = (pointMinutes - startMinutes + 1440) % 1440
    if (elapsed < duration) {
      return { active: true, progress: elapsed / duration }
    }
  }

  return { active: false, progress: 0 }
}

export function simulateTemperatureRange({
  values,
  times,
  from,
  to,
  setpoint,
  defrostSettings,
  normalRangeOverride,
  defrostRangeOverride,
  useDefrost,
  maxStep,
  defrostJitter,
  decimals,
  random = Math.random,
}) {
  const firstRaw = values[from]
  const firstNormal = getNormalRange(
    firstRaw,
    setpoint,
    defrostSettings,
    normalRangeOverride,
  )
  let previous =
    from > 0
      ? values[from - 1]
      : firstRaw >= firstNormal.low && firstRaw <= firstNormal.high
        ? firstRaw
        : (firstNormal.low + firstNormal.high) / 2
  const edits = []

  for (let index = from; index <= to; index += 1) {
    const rawNum = values[index]
    const normalRange = getNormalRange(
      rawNum,
      setpoint,
      defrostSettings,
      normalRangeOverride,
    )
    const timestamp = new Date(times[index])
    const pointMinutes = timestamp.getHours() * 60 + timestamp.getMinutes()
    const defrostState = useDefrost
      ? getDefrostState(
          { ...defrostSettings, enabled: true },
          pointMinutes,
        )
      : { active: false, progress: 0 }
    const range = defrostState.active
      ? getDefrostRange(
          normalRange.high,
          setpoint,
          defrostSettings,
          defrostRangeOverride,
        )
      : normalRange
    const low = range.low
    const high = range.high
    const maxStepThisTick = defrostState.active && previous >= low
      ? defrostJitter
      : maxStep
    const targetFactor = !defrostState.active
      ? 0.5
      : defrostState.progress < 0.75
        ? 0.75
        : 0.3
    const pullRate = defrostState.active ? 0.25 : 0.08
    const targetCenter = low + (high - low) * targetFactor
    const step = (random() * 2 - 1) * maxStepThisTick
    const pull = (targetCenter - previous) * pullRate
    const clampedTarget = Math.max(
      low,
      Math.min(high, previous + step + pull),
    )
    const delta = Math.max(-maxStep, Math.min(maxStep, clampedTarget - previous))
    const next = Math.max(
      -100,
      Math.min(150, Number((previous + delta).toFixed(decimals))),
    )
    edits.push({ index, newValue: next })
    previous = next
  }

  return edits
}
