const pad = (value) => String(value).padStart(2, '0')

export const HOUR = 3_600_000
export const DAY = 86_400_000

/** Date → value accepted by <input type="datetime-local"> */
export function toLocalInput(date) {
  const value = new Date(date)
  return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}T${pad(
    value.getHours(),
  )}:${pad(value.getMinutes())}`
}

/** <input type="datetime-local"> value → Date (or null) */
export function parseLocalInput(value) {
  if (!value) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

const timeFormatter = new Intl.DateTimeFormat('en-GB', {
  hour: '2-digit', 
  minute: '2-digit',
})

const clockFormatter = new Intl.DateTimeFormat('en-GB', {
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
})

const dayFormatter = new Intl.DateTimeFormat('en-GB', {
  weekday: 'short',
  day: '2-digit',
  month: 'short',
})

const dateTimeFormatter = new Intl.DateTimeFormat('en-GB', {
  day: '2-digit',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
})

const weekdayFormatter = new Intl.DateTimeFormat('en-GB', { weekday: 'short' })
const shortDateFormatter = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short' })

const tooltipFormatter = new Intl.DateTimeFormat('en-GB', {
  weekday: 'short',
  day: '2-digit',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
})

export const formatClock = (date) => clockFormatter.format(new Date(date))
export const formatDay = (date) => dayFormatter.format(new Date(date))
export const formatDateTime = (date) => dateTimeFormatter.format(new Date(date))

export function formatAxisLabel(timestamp, spanMs) {
  const date = new Date(timestamp)
  if (spanMs <= 36 * HOUR) return timeFormatter.format(date)
  if (spanMs <= 4 * DAY) return `${weekdayFormatter.format(date)} ${timeFormatter.format(date)}`
  return shortDateFormatter.format(date)
}

export const formatTooltipTime = (timestamp) => tooltipFormatter.format(new Date(timestamp))

export function formatRange(from, to) {
  if (!from || !to) return 'No range selected'
  return `${formatDateTime(from)} → ${formatDateTime(to)}`
}

export function formatDuration(ms) {
  const hours = ms / HOUR
  if (hours < 36) return `${Math.max(1, Math.round(hours))} hours`
  const days = hours / 24
  if (days < 7) return `${Math.round(days)} days`
  const weeks = days / 7
  return `${weeks.toFixed(1).replace('.0', '')} weeks`
}

export function csvTimestamp(date = new Date()) {
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(
    date.getHours(),
  )}${pad(date.getMinutes())}`
}
