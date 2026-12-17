// ─────────────────────────────────────────────────────────────
// Static room and chart configuration
// ─────────────────────────────────────────────────────────────

export const ROOMS = [
  { id: 'room1', name: 'room1', product: 'Dairy & Chilled', baseTemp: 22.4, target: 25.0 },
  { id: 'room2', name: 'room2', product: 'Fresh Produce', baseTemp: 23.1, target: 25.0 },
  { id: 'room3', name: 'room3', product: 'Frozen Goods', baseTemp: 21.6, target: 25.0 },
  { id: 'room4', name: 'room4', product: 'Meat & Poultry', baseTemp: 24.2, target: 25.0 },
  { id: 'room5', name: 'room5', product: 'Seafood', baseTemp: 20.9, target: 25.0 },
  { id: 'room6', name: 'room6', product: 'Beverages', baseTemp: 22.7, target: 25.0 },
  { id: 'room7', name: 'room7', product: 'Pharma Storage', baseTemp: 25.9, target: 25.0 },
  { id: 'room8', name: 'room8', product: 'Bakery', baseTemp: 23.4, target: 25.0 },
  { id: 'room9', name: 'room9', product: 'Fruit & Vegetables', baseTemp: 21.8, target: 25.0 },
  { id: 'room10', name: 'room10', product: 'Chilled Distribution', baseTemp: 23.7, target: 25.0 },
  { id: 'room11', name: 'room11', product: 'Ice Cream', baseTemp: 22.0, target: 25.0 },
]

export const PRESETS = [
  { id: '24h', label: '24 hrs', short: '24 h', hours: 24, requestKey: '24hr' },
  { id: '3d', label: '3 days', short: '3 d', hours: 72, requestKey: '3days' },
  { id: '1w', label: '1 week', short: '1 w', hours: 168, requestKey: '1week' },
  { id: '2w', label: '2 weeks', short: '2 w', hours: 336, requestKey: '2week' },
]

export const SERIES_META = [
  { id: 's1', name: 'Room Temp.1', short: 'Temp 1', color: '#2563EB', coil: 1 },
  { id: 's2', name: 'Room Temp.2', short: 'Temp 2', color: '#1E293B', coil: 2 },
  { id: 's3', name: 'Room Temp.3', short: 'Temp 3', color: '#10B981', coil: 3 },
]

export const SETPOINT_GROUPS = Array.from({ length: 10 }, (_, index) => `Group ${index + 1}`)

export const DEFAULT_SETPOINTS = Object.fromEntries(
  ROOMS.map((room) => [
    room.id,
    {
      activeGroup: SETPOINT_GROUPS[0],
      groups: Object.fromEntries(
        SETPOINT_GROUPS.map((group) => [
          group,
          Object.fromEntries(
            SERIES_META.map((series) => [
              series.coil,
              { min: 10, max: room.target, defrostMin: 0, defrostMax: 10 },
            ]),
          ),
        ]),
      ),
    },
  ]),
)

