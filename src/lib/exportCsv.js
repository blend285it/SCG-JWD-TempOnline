import { csvTimestamp } from './format'
import { SERIES_META } from '../data/monitoring'
import ExcelJS from 'exceljs'

function downloadCsv(filename, rows) {
  const escape = (value) => `"${String(value).replaceAll('"', '""')}"`
  const content = rows.map((row) => row.map(escape).join(',')).join('\r\n')
  const blob = new Blob([`\uFEFF${content}`], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1500)
}

function downloadExcel(filename, buffer) {
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1500)
}

function safeFilename(value) {
  return String(value).replace(/[<>:"/\\|?*]/g, '-')
}

function uniqueWorksheetName(value, usedNames) {
  const base = (String(value).replace(/[\[\]\*\/\\?:]/g, '-') || 'Room').slice(0, 31)
  let name = base
  let suffix = 2
  while (usedNames.has(name.toLowerCase())) {
    const marker = ` ${suffix}`
    suffix += 1
    name = `${base.slice(0, 31 - marker.length)}${marker}`
  }
  usedNames.add(name.toLowerCase())
  return name
}

export function exportRoomCsv(room, data) {
  const rows = [
    ['Timestamp', ...data.series.map((series) => `${series.name} (${series.unit || '°C'})`)],
    ...data.times.map((timestamp, index) => [
      new Date(timestamp).toISOString(),
      ...data.series.map((series) => series.values[index].toFixed(2)),
    ]),
  ]
  downloadCsv(`${safeFilename(room.label || room.roomId || room.id)}_temperature_${csvTimestamp()}.csv`, rows)
}

export async function exportAllRoomsExcel(rooms, setpoints, telemetryByRoom) {
  const workbook = new ExcelJS.Workbook()
  const exportedAt = new Date().toISOString()
  const toExcelNumber = (value) => {
    const number = Number(value)
    return Number.isFinite(number) ? Number(number.toFixed(2)) : null
  }
  const usedWorksheetNames = new Set()

  rooms.forEach((room) => {
    const data = telemetryByRoom[room.id]
    if (!data) {
      throw new Error(`No telemetry data is available for ${room.roomId || room.id}.`)
    }

    const roomSetpoints = setpoints[room.id]
    const limits = roomSetpoints?.groups?.[roomSetpoints.activeGroup]
    if (!limits) {
      throw new Error(`No setpoints are available for ${room.roomId || room.id}.`)
    }

    const headers = [
      'Timestamp',
      'Room',
      'Product',
      ...SERIES_META.map((series) => {
        const sensor = data.series.find((item) => item.coil === series.coil)
        return `${sensor?.name ?? `Coil ${series.coil}`} (${sensor?.unit || '°C'})`
      }),
      'Max Temp (°C)',
      ...SERIES_META.flatMap((series) => [
        `Coil ${series.coil} Min Setpoint (°C)`,
        `Coil ${series.coil} Max Setpoint (°C)`,
        `Coil ${series.coil} Defrost Min (°C)`,
        `Coil ${series.coil} Defrost Max (°C)`,
      ]),
      'Status',
      'Exported At',
    ]
    const worksheet = workbook.addWorksheet(
      uniqueWorksheetName(room.label || room.roomId || room.id, usedWorksheetNames),
    )
    worksheet.columns = headers.map((header) => ({
      width: Math.min(Math.max(header.length + 2, 14), 30),
    }))
    worksheet.addRow(headers)

    data.times.forEach((timestamp, index) => {
      const coilValues = SERIES_META.map((series) => {
        const sensor = data.series.find((item) => item.coil === series.coil)
        const value = sensor?.values[index]
        return Number.isFinite(value) ? toExcelNumber(value) : null
      })
      const temperatureCoils = data.series
        .filter((series) => !series.isSetpoint)
        .map((series) => ({
          coil: series.coil,
          temp: series.values[index],
        }))
        .filter((coil) => Number.isFinite(coil.temp))
      const belowMin = temperatureCoils.some((coil) => {
        const minimum = Number(limits?.[coil.coil]?.min)
        return Number.isFinite(minimum) && coil.temp < minimum
      })
      const aboveMax = temperatureCoils.some((coil) => {
        const maximum = Number(limits?.[coil.coil]?.max)
        return Number.isFinite(maximum) && coil.temp > maximum
      })
      worksheet.addRow([
        new Date(timestamp),
        room.roomId || room.id,
        data.roomName || room.product,
        ...coilValues,
        temperatureCoils.length > 0
          ? toExcelNumber(Math.max(...temperatureCoils.map((coil) => coil.temp)))
          : null,
        ...SERIES_META.flatMap((series) => [
          toExcelNumber(limits?.[series.coil]?.min),
          toExcelNumber(limits?.[series.coil]?.max),
          toExcelNumber(limits?.[series.coil]?.defrostMin),
          toExcelNumber(limits?.[series.coil]?.defrostMax),
        ]),
        belowMin && aboveMax ? 'Outside range' : belowMin ? 'Below min' : aboveMax ? 'Above max' : 'Normal',
        exportedAt,
      ])
    })

    worksheet.getRow(1).font = { bold: true }
    worksheet.getColumn(1).numFmt = 'yyyy-mm-dd hh:mm:ss'
    worksheet.views = [{ state: 'frozen', ySplit: 1 }]
  })

  const buffer = await workbook.xlsx.writeBuffer()
  downloadExcel(`pacific_cold_chain_all_rooms_${csvTimestamp()}.xlsx`, buffer)
}
