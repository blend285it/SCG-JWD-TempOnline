import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Header from './components/Header'
import Sidebar from './components/Sidebar'
import MonitoringPanel from './components/MonitoringPanel'
import Toast from './components/Toast'
import LoginScreen from './components/LoginScreen'
import HomeImageModal from './components/modals/HomeImageModal'
import UserManagementModal from './components/modals/UserManagementModal'
import SetpointModal from './components/modals/SetpointModal'
import DefrostModal from './components/modals/DefrostModal'
import DefrostSettingsModal from './components/modals/DefrostSettingsModal'
import SystemLogsModal from './components/modals/SystemLogsModal'
import LogoutModal from './components/modals/LogoutModal'
import { useNow } from './hooks/useNow'
import {
  DEFAULT_SETPOINTS,
  PRESETS,
  ROOMS,
} from './data/monitoring'
import { formatDuration, formatRange, parseLocalInput, toLocalInput } from './lib/format'
import { exportAllRoomsExcel, exportRoomCsv } from './lib/exportCsv'
import { fetchNewsFeed, saveNewsFeedImage } from './lib/newsFeed'
import { authenticate, fetchUsers, getTokenExpiration } from './lib/auth'
import { fetchConfigurations } from './lib/configuration'
import { buildRoomTelemetry, fetchTelemetry } from './lib/telemetry'
import { getIntervalBounds, updateChartData } from './lib/chartData'
import { fetchDefrostSettings } from './lib/defrostSettings'
import {
  fetchRoomSetpoints,
  saveRooms as saveRoomsRequest,
  saveRoomSetpoints as saveRoomSetpointsRequest,
} from './lib/roomSetpoints'

const HOUR = 3_600_000
const MAX_RANGE = 31 * 24 * HOUR
const MAX_TIMEOUT = 2_147_483_647
const AUTH_TOKEN_KEY = 'temperature-online.auth-token'
const AUTH_USERNAME_KEY = 'temperature-online.auth-username'

function getStoredAuthToken() {
  try {
    const storedToken = window.localStorage.getItem(AUTH_TOKEN_KEY)
    if (storedToken) return storedToken

    const legacyToken = window.sessionStorage.getItem(AUTH_TOKEN_KEY) ?? ''
    if (!legacyToken) return ''

    window.localStorage.setItem(AUTH_TOKEN_KEY, legacyToken)
    window.sessionStorage.removeItem(AUTH_TOKEN_KEY)
    return legacyToken
  } catch {
    return ''
  }
}

function getStoredAuthUsername() {
  try {
    const storedUsername = window.localStorage.getItem(AUTH_USERNAME_KEY)
    if (storedUsername) return storedUsername

    const legacyUsername = window.sessionStorage.getItem(AUTH_USERNAME_KEY) ?? ''
    if (!legacyUsername) return ''

    window.localStorage.setItem(AUTH_USERNAME_KEY, legacyUsername)
    window.sessionStorage.removeItem(AUTH_USERNAME_KEY)
    return legacyUsername
  } catch {
    return ''
  }
}

function makeRoomKey(mac, roomId) {
  return `${mac.trim().toUpperCase()}::${roomId.trim().toLowerCase()}`
}

function normalizePermissionRoomId(roomId) {
  const normalized = String(roomId).trim().toLowerCase().replace(/[^a-z0-9]/g, '')
  return normalized.startsWith('room') ? normalized : `room${normalized}`
}

function parseRoomPermissions(value) {
  let permissionMap = value ?? {}
  if (typeof permissionMap === 'string') {
    try {
      permissionMap = JSON.parse(permissionMap)
    } catch {
      throw new Error('The room_permission value is not valid JSON.')
    }
  }
  if (
    !permissionMap ||
    typeof permissionMap !== 'object' ||
    Array.isArray(permissionMap)
  ) {
    throw new Error('The room_permission value must map host addresses to room lists.')
  }

  const permissions = new Map()
  Object.entries(permissionMap).forEach(([mac, rooms]) => {
    if (!mac.trim() || !Array.isArray(rooms)) {
      throw new Error('The room_permission value must map host addresses to room lists.')
    }
    permissions.set(
      mac.trim().toUpperCase(),
      new Set(
        rooms.map((roomId) => {
          if (
            (typeof roomId !== 'string' && typeof roomId !== 'number') ||
            !String(roomId).trim()
          ) {
            throw new Error('The room_permission value contains an invalid room id.')
          }
          return normalizePermissionRoomId(roomId)
        }),
      ),
    )
  })
  return permissions
}

function hasRoomPermission(permissions, mac, roomId) {
  return permissions.get(mac.trim().toUpperCase())?.has(
    normalizePermissionRoomId(roomId),
  ) ?? false
}

function hasAnyRoomPermission(permissions, mac) {
  return (permissions.get(mac.trim().toUpperCase())?.size ?? 0) > 0
}

function decodeJwtPayload(token) {
  try {
    const encodedPayload = token.split('.')[1]
    if (!encodedPayload) return null
    const base64Payload = encodedPayload.replace(/-/g, '+').replace(/_/g, '/')
    const paddedPayload = base64Payload.padEnd(
      Math.ceil(base64Payload.length / 4) * 4,
      '=',
    )
    const binary = window.atob(paddedPayload)
    const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0))
    return JSON.parse(new TextDecoder().decode(bytes))
  } catch {
    return null
  }
}

function makeChartEditKey(mac, roomId, coilNo, timestamp, id) {
  return `${mac.trim().toUpperCase()}::${roomId.trim().toLowerCase()}::${coilNo}::${id || timestamp}`
}

function hasChartRoomPermission(claims, room) {
  if (!claims || !room) return false
  try {
    const permissions = parseRoomPermissions(claims.room_permission)
    return hasRoomPermission(permissions, room.mac, room.roomId)
  } catch {
    return false
  }
}

function getDefaultRoomSetpoints(roomId) {
  return DEFAULT_SETPOINTS[roomId] ?? DEFAULT_SETPOINTS.room10
}

function mergeRoomSetpoints(setpoints, configurations) {
  const nextSetpoints = { ...setpoints }

  configurations.forEach((configuration) => {
    configuration.rooms.forEach((room) => {
      const key = makeRoomKey(configuration.mac, room.roomId)
      const current =
        nextSetpoints[key] ?? getDefaultRoomSetpoints(room.roomId)
      const apiGroups = {}
      Object.entries(room.setpointGroups ?? {}).forEach(([groupName, groupCoils]) => {
        apiGroups[groupName] = Object.fromEntries(
          groupCoils.map((coil) => [
            coil.coilNo,
            {
              min: coil.min,
              max: coil.max,
              defrostMin: coil.defrostMin,
              defrostMax: coil.defrostMax,
            },
          ]),
        )
      })
      if (!apiGroups[room.setpointGroup]) {
        apiGroups[room.setpointGroup] = Object.fromEntries(
          room.coils.map((coil) => [
            coil.coilNo,
            {
              min: coil.min,
              max: coil.max,
              defrostMin: coil.defrostMin,
              defrostMax: coil.defrostMax,
            },
          ]),
        )
      }

      nextSetpoints[key] = {
        ...current,
        activeGroup: room.setpointGroup,
        fullName: room.fullName,
        zone: room.zone,
        groups: {
          ...current.groups,
          ...apiGroups,
        },
      }
    })
  })

  return nextSetpoints
}

function applySavedSetpointPayload(setpoints, payload) {
  const roomId = payload.room
  const key = makeRoomKey(payload.mac, roomId)
  const current = setpoints[key] ?? getDefaultRoomSetpoints(roomId)
  const group = payload.setpoint_group ?? current.activeGroup
  const coils = Array.isArray(payload.coils) ? payload.coils : [payload]
  const updatedLimits = Object.fromEntries(
    coils.map((coil) => {
      const existing = current.groups[group]?.[coil.coil_no]
      return [
        coil.coil_no,
        {
          min: coil.min_temp,
          max: coil.max_temp,
          ...(existing?.defrostMin !== undefined
            ? { defrostMin: existing.defrostMin }
            : {}),
          ...(existing?.defrostMax !== undefined
            ? { defrostMax: existing.defrostMax }
            : {}),
        },
      ]
    }),
  )

  return {
    ...setpoints,
    [key]: {
      ...current,
      activeGroup: group,
      groups: {
        ...current.groups,
        [group]: { ...current.groups[group], ...updatedLimits },
      },
    },
  }
}

function applySavedSetpointConfiguration(configurations, payload) {
  const coils = Array.isArray(payload.coils) ? payload.coils : [payload]

  return configurations.map((configuration) => {
    if (configuration.mac !== payload.mac) return configuration

    const updateRawRoom = (room) => {
      if (
        typeof room.room !== 'string' ||
        room.room.trim().toLowerCase() !== payload.room.toLowerCase()
      ) {
        return room
      }

      return {
        ...room,
        ...(payload.setpoint_group ? { setpoint_group: payload.setpoint_group } : {}),
        coils: room.coils.map((coil) => {
          const update = coils.find(
            (item) => Number(item.coil_no) === Number(coil.coil_no),
          )
          if (!update) return coil
          return {
            ...coil,
            min_temp: update.min_temp,
            max_temp: update.max_temp,
            ...(update.defrost_min !== undefined ? { defrost_min: update.defrost_min } : {}),
            ...(update.defrost_max !== undefined ? { defrost_max: update.defrost_max } : {}),
          }
        }),
      }
    }

    return {
      ...configuration,
      source: configuration.source
        ? {
            ...configuration.source,
            rooms: configuration.source.rooms.map(updateRawRoom),
          }
        : configuration.source,
      rooms: configuration.rooms.map((room) => {
        if (room.roomId !== payload.room) return room

        return {
          ...room,
          setpointGroup: payload.setpoint_group ?? room.setpointGroup,
          coils: room.coils.map((coil) => {
            const update = coils.find((item) => item.coil_no === coil.coilNo)
            if (!update) return coil
            return {
              ...coil,
              min: update.min_temp,
              max: update.max_temp,
              ...(update.defrost_min !== undefined ? { defrostMin: update.defrost_min } : {}),
              ...(update.defrost_max !== undefined ? { defrostMax: update.defrost_max } : {}),
            }
          }),
        }
      }),
    }
  })
}

export default function App() {
  const now = useNow(30_000)
  const panelRef = useRef(null)
  const toastTimer = useRef(null)
  const defrostTimers = useRef({})
  const galleryRef = useRef([])
  const lastRefreshKey = useRef(0)

  const [selectedRoomId, setSelectedRoomId] = useState('')
  const [preset, setPreset] = useState('24h')
  const [nowMode, setNowMode] = useState(true)
  const [fromInput, setFromInput] = useState(() =>
    toLocalInput(new Date(Date.now() - 24 * HOUR)),
  )
  const [toInput, setToInput] = useState(() => toLocalInput(new Date()))
  const [refreshKey, setRefreshKey] = useState(0)
  const [setpoints, setSetpoints] = useState(DEFAULT_SETPOINTS)
  const [visibleSeries, setVisibleSeries] = useState({ s1: true, s2: true, s3: true })
  const [showGrid, setShowGrid] = useState(true)
  const [showDefrost, setShowDefrost] = useState(true)
  const [modal, setModal] = useState('homeImages')
  const [authToken, setAuthToken] = useState(getStoredAuthToken)
  const [currentUsername, setCurrentUsername] = useState(getStoredAuthUsername)
  const [authStorageError, setAuthStorageError] = useState('')
  const [runtimeErrorNotice, setRuntimeErrorNotice] = useState('')
  const [toast, setToast] = useState(null)
  const [defrosting, setDefrosting] = useState({})
  const [gallery, setGallery] = useState([])
  const [galleryLoading, setGalleryLoading] = useState(true)
  const [users, setUsers] = useState([])
  const [userAvailableRooms, setUserAvailableRooms] = useState([])
  const [usersLoading, setUsersLoading] = useState(false)
  const [usersError, setUsersError] = useState('')
  const [usersReloadKey, setUsersReloadKey] = useState(0)
  const [usersProfileKey, setUsersProfileKey] = useState('')
  const [configurations, setConfigurations] = useState([])
  const [configurationLoading, setConfigurationLoading] = useState(false)
  const [configurationError, setConfigurationError] = useState('')
  const [roomSetpointConfigurations, setRoomSetpointConfigurations] = useState([])
  const [roomSetpointsLoading, setRoomSetpointsLoading] = useState(false)
  const [roomSetpointsError, setRoomSetpointsError] = useState('')
  const [roomSetpointsReloadKey, setRoomSetpointsReloadKey] = useState(0)
  const [defrostSettingsConfigurations, setDefrostSettingsConfigurations] = useState([])
  const [defrostSettingsLoading, setDefrostSettingsLoading] = useState(false)
  const [defrostSettingsError, setDefrostSettingsError] = useState('')
  const [telemetryRecords, setTelemetryRecords] = useState([])
  const [telemetryLoading, setTelemetryLoading] = useState(false)
  const [telemetryError, setTelemetryError] = useState('')
  const [chartEditMode, setChartEditMode] = useState(false)
  const [pendingChartEdits, setPendingChartEdits] = useState([])
  const [chartSaving, setChartSaving] = useState(false)
  const [chartSaveProgress, setChartSaveProgress] = useState(null)
  const tokenExpiration = authToken ? getTokenExpiration(authToken) : null
  const isAuthenticated =
    Boolean(authToken) && (tokenExpiration === null || tokenExpiration * 1000 > Date.now())
  const requestedUsersProfileKey =
    `${authToken}::${currentUsername.trim().toLowerCase()}::${usersReloadKey}`
  const currentUser = useMemo(
    () =>
      users.find(
        (user) =>
          user.username.trim().toLowerCase() === currentUsername.trim().toLowerCase(),
      ),
    [users, currentUsername],
  )
  const permissionAccess = useMemo(() => {
    try {
      return {
        permissions: currentUser
          ? parseRoomPermissions(currentUser.roomPermission)
          : new Map(),
        error: '',
      }
    } catch (error) {
      return {
        permissions: new Map(),
        error: error instanceof Error ? error.message : 'Unable to read room permissions.',
      }
    }
  }, [currentUser])
  const roomAccessError = usersError || permissionAccess.error
  const roomAccessReady =
    usersProfileKey === requestedUsersProfileKey &&
    !usersLoading &&
    !roomAccessError
  const roomAccessLoading =
    isAuthenticated && !roomAccessReady && !roomAccessError
  const selectedRangeKey =
    PRESETS.find((option) => option.id === preset)?.requestKey ?? 'custom'
  const jwtClaims = useMemo(() => decodeJwtPayload(authToken), [authToken])
  const isAdministrator = jwtClaims?.level === 'Administrator'

  const notify = useCallback((message, type = 'success') => {
    window.clearTimeout(toastTimer.current)
    setToast({ id: Date.now(), message, type })
    toastTimer.current = window.setTimeout(() => setToast(null), 4200)
  }, [])

  useEffect(() => {
    const reportError = (message) => {
      if (isAuthenticated) {
        notify(message, 'warning')
      } else {
        setRuntimeErrorNotice(message)
      }
    }
    const handleError = (event) => {
      if (!event.message && !event.error) return
      reportError(
        `Unexpected application error: ${event.message || 'An unknown error occurred.'}`,
      )
    }
    const handleUnhandledRejection = (event) => {
      const reason = event.reason
      const detail =
        reason instanceof Error
          ? reason.message
          : typeof reason === 'string'
            ? reason
            : ''
      reportError(
        `Unexpected asynchronous error${detail ? `: ${detail}` : '.'}`,
      )
    }

    window.addEventListener('error', handleError)
    window.addEventListener('unhandledrejection', handleUnhandledRejection)
    return () => {
      window.removeEventListener('error', handleError)
      window.removeEventListener('unhandledrejection', handleUnhandledRejection)
    }
  }, [isAuthenticated, notify])

  const refreshGallery = useCallback(async () => {
    setGalleryLoading(true)
    const newsFeed = await fetchNewsFeed(authToken)
    galleryRef.current.forEach((image) => URL.revokeObjectURL(image.src))
    galleryRef.current = newsFeed
      ? [{
          id: newsFeed.metadata.filename,
          name: newsFeed.metadata.originalName || newsFeed.metadata.filename || 'News Feed',
          src: newsFeed.src,
        }]
      : []
    setGallery(galleryRef.current)
    setGalleryLoading(false)
  }, [authToken])

  useEffect(() => {
    if (!isAuthenticated || !authToken) {
      setGallery([])
      setGalleryLoading(false)
      return
    }
    refreshGallery().catch((error) => {
      setGalleryLoading(false)
      notify(error instanceof Error ? error.message : 'Unable to load News Feed.', 'warning')
    })
  }, [isAuthenticated, authToken, refreshGallery, notify])

  useEffect(() => {
    if (!isAuthenticated || !authToken) {
      setUsers([])
      setUserAvailableRooms([])
      setUsersProfileKey('')
      setUsersLoading(false)
      setUsersError('')
      setTelemetryLoading(false)
      return undefined
    }

    const controller = new AbortController()
    setUsersLoading(true)
    setUsersError('')
    setUsersProfileKey('')
    setUsers([])
    setUserAvailableRooms([])
    setTelemetryRecords([])
    setTelemetryLoading(false)
    setTelemetryError('')

    fetchUsers(authToken, { signal: controller.signal })
      .then(({ users: nextUsers, availableRooms: nextAvailableRooms }) => {
        setUsers(nextUsers)
        setUserAvailableRooms(nextAvailableRooms)
        setUsersProfileKey(requestedUsersProfileKey)
      })
      .catch((error) => {
        if (error?.name !== 'AbortError') {
          setUsersError(error instanceof Error ? error.message : 'Unable to load users.')
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setUsersLoading(false)
      })

    return () => controller.abort()
  }, [isAuthenticated, authToken, requestedUsersProfileKey])

  useEffect(() => {
    if (!isAuthenticated || !authToken) return undefined

    const controller = new AbortController()
    setConfigurationLoading(true)
    setConfigurationError('')

    fetchConfigurations(authToken, { signal: controller.signal })
      .then((items) => {
        setConfigurations(items)
        if (items.length === 0) {
          setConfigurationError('No host configurations are available for this account.')
        }
      })
      .catch((error) => {
        if (error?.name !== 'AbortError') {
          setConfigurationError(
            error instanceof Error ? error.message : 'Unable to load host configurations.',
          )
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setConfigurationLoading(false)
      })

    return () => controller.abort()
  }, [isAuthenticated, authToken])

  useEffect(() => {
    if (!isAuthenticated || !authToken) return undefined

    const controller = new AbortController()
    setRoomSetpointsLoading(true)
    setRoomSetpointsError('')
    setRoomSetpointConfigurations([])

    fetchRoomSetpoints(authToken, { signal: controller.signal })
      .then(setRoomSetpointConfigurations)
      .catch((error) => {
        if (error?.name !== 'AbortError') {
          setRoomSetpointsError(
            error instanceof Error ? error.message : 'Unable to load room setpoints.',
          )
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setRoomSetpointsLoading(false)
      })

    return () => controller.abort()
  }, [isAuthenticated, authToken, roomSetpointsReloadKey])

  useEffect(() => {
    if (!isAuthenticated || !authToken) return undefined

    const controller = new AbortController()
    setDefrostSettingsLoading(true)
    setDefrostSettingsError('')
    setDefrostSettingsConfigurations([])

    fetchDefrostSettings(authToken, { signal: controller.signal })
      .then(setDefrostSettingsConfigurations)
      .catch((error) => {
        if (error?.name !== 'AbortError') {
          setDefrostSettingsError(
            error instanceof Error ? error.message : 'Unable to load defrost settings.',
          )
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setDefrostSettingsLoading(false)
      })

    return () => controller.abort()
  }, [isAuthenticated, authToken])

  useEffect(() => {
    setSetpoints((current) => mergeRoomSetpoints(current, roomSetpointConfigurations))
  }, [roomSetpointConfigurations])

  const permittedConfigurations = useMemo(
    () =>
      roomAccessReady
        ? configurations.filter(
            (configuration) =>
              hasAnyRoomPermission(permissionAccess.permissions, configuration.mac),
          )
        : [],
    [configurations, permissionAccess.permissions, roomAccessReady],
  )
  const permittedRoomSetpointConfigurations = useMemo(
    () =>
      roomAccessReady
        ? roomSetpointConfigurations
            .map((configuration) => ({
              ...configuration,
              rooms: configuration.rooms.filter((room) =>
                hasRoomPermission(
                  permissionAccess.permissions,
                  configuration.mac,
                  room.roomId,
                ),
              ),
            }))
            .filter((configuration) => configuration.rooms.length > 0)
        : [],
    [roomAccessReady, roomSetpointConfigurations, permissionAccess.permissions],
  )

  const roomEmptyMessage = roomAccessLoading
    ? 'Checking room access…'
    : roomAccessError
      ? 'Unable to verify room permissions.'
      : configurationLoading
        ? 'Loading room configuration…'
        : configurationError
          ? 'Room configurations could not be loaded.'
          : permittedConfigurations.length > 0
            ? 'No telemetry is available for rooms you can access.'
            : 'No rooms are assigned to this account.'

  useEffect(() => {
    if (
      !isAuthenticated ||
      !authToken ||
      !roomAccessReady ||
      configurations.length === 0
    ) {
      return undefined
    }

    const accessibleConfigurations = configurations.filter(
      (configuration) =>
        hasAnyRoomPermission(permissionAccess.permissions, configuration.mac),
    )
    if (accessibleConfigurations.length === 0) {
      setTelemetryRecords([])
      setTelemetryError('')
      setTelemetryLoading(false)
      return undefined
    }

    const controller = new AbortController()
    const isManualRefresh = refreshKey > lastRefreshKey.current
    if (isManualRefresh) lastRefreshKey.current = refreshKey
    setTelemetryLoading(true)
    setTelemetryError('')

    Promise.allSettled(
      accessibleConfigurations.map(async (configuration) => {
        const records = await fetchTelemetry(
          authToken,
          configuration.mac,
          selectedRangeKey,
          { signal: controller.signal },
        )
        return records
          .filter((record) =>
            hasRoomPermission(
              permissionAccess.permissions,
              configuration.mac,
              record.roomId,
            ),
          )
          .map((record) => ({
            ...record,
            mac: configuration.mac,
            host: configuration.host,
          }))
      }),
    )
      .then((results) => {
        if (controller.signal.aborted) return

        const records = []
        const errors = []
        results.forEach((result, index) => {
          if (result.status === 'fulfilled') {
            records.push(...result.value)
          } else {
            errors.push(
              `${accessibleConfigurations[index].host}: ${
                result.reason instanceof Error
                  ? result.reason.message
                  : 'Unable to load telemetry.'
              }`,
            )
          }
        })

        setTelemetryRecords(records)
        setTelemetryError(errors.join(' '))
        if (isManualRefresh) {
          notify(
            errors.length > 0
              ? `Telemetry refreshed with errors from ${errors.length} host(s).`
              : 'Telemetry refreshed from all hosts.',
            errors.length > 0 ? 'warning' : 'success',
          )
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setTelemetryLoading(false)
      })

    return () => controller.abort()
  }, [
    isAuthenticated,
    authToken,
    configurations,
    permissionAccess.permissions,
    roomAccessReady,
    selectedRangeKey,
    refreshKey,
    notify,
  ])

  useEffect(
    () => () => {
      window.clearTimeout(toastTimer.current)
      Object.values(defrostTimers.current).forEach((timer) => window.clearTimeout(timer))
      galleryRef.current.forEach((image) => URL.revokeObjectURL(image.src))
    },
    [],
  )

  const toInputValue = nowMode ? toLocalInput(new Date(now)) : toInput
  const fromDate = parseLocalInput(fromInput)
  const toDate = nowMode ? new Date(now) : parseLocalInput(toInputValue)
  const fromTs = fromDate ? fromDate.getTime() : Number.NaN
  const toTs = toDate ? toDate.getTime() : Number.NaN
  const spanMs = toTs - fromTs

  const timeError = !Number.isFinite(fromTs) || !Number.isFinite(toTs)
    ? 'Please enter a valid date and time for both fields.'
    : fromTs >= toTs
      ? '“From” must be earlier than “To”.'
      : spanMs > MAX_RANGE
        ? 'Select a time range of 31 days or less.'
        : null

  const dashboardRooms = useMemo(() => {
    const roomsByKey = new Map()

    userAvailableRooms.forEach((configuration) => {
      const mac = String(configuration.mac ?? '').trim()
      if (!mac) return

      configuration.rooms.forEach((backendRoom) => {
        const roomId = normalizePermissionRoomId(backendRoom.room)
        const key = makeRoomKey(mac, roomId)
        if (roomsByKey.has(key)) return

        const definition = ROOMS.find((item) => item.id === roomId)
        const hostConfiguration = configurations.find(
          (item) => item.mac.trim().toUpperCase() === mac.toUpperCase(),
        )
        const setpointConfiguration = roomSetpointConfigurations.find(
          (item) => item.mac.trim().toUpperCase() === mac.toUpperCase(),
        )
        const setpointRoom = setpointConfiguration?.rooms.find(
          (item) => normalizePermissionRoomId(item.roomId) === roomId,
        )

        roomsByKey.set(key, {
          ...definition,
          id: key,
          roomId,
          mac,
          host: hostConfiguration?.host || 'Host',
          product: definition?.product || 'Cold Storage',
          fullName: setpointRoom?.fullName || backendRoom.fullName || roomId,
          setpointGroup: setpointRoom?.setpointGroup ?? '',
        })
      })
    })

    const shouldUseTelemetryFallback = roomsByKey.size === 0
    telemetryRecords.forEach((record) => {
      if (!record.mac) return
      const key = makeRoomKey(record.mac, record.roomId)
      if (roomsByKey.has(key)) return
      if (!shouldUseTelemetryFallback) return

      const definition = ROOMS.find((item) => item.id === record.roomId)
      const configuration = configurations.find((item) => item.mac === record.mac)
      const setpointConfiguration = roomSetpointConfigurations.find(
        (item) => item.mac === record.mac,
      )
      const setpointRoom = setpointConfiguration?.rooms.find(
        (item) => normalizePermissionRoomId(item.roomId) === normalizePermissionRoomId(record.roomId),
      )
      roomsByKey.set(key, {
        ...definition,
        id: key,
        roomId: record.roomId,
        mac: record.mac,
        host: record.host || configuration?.host || 'Host',
        product: definition?.product || 'Cold Storage',
        setpointGroup: setpointRoom?.setpointGroup ?? '',
      })
    })

    const rooms = [...roomsByKey.values()]
    return rooms
      .sort((left, right) => {
        const leftGroupMatch = String(left.setpointGroup).match(/(\d+)/)
        const rightGroupMatch = String(right.setpointGroup).match(/(\d+)/)
        const leftGroup = leftGroupMatch ? Number(leftGroupMatch[1]) : Number.MAX_SAFE_INTEGER
        const rightGroup = rightGroupMatch ? Number(rightGroupMatch[1]) : Number.MAX_SAFE_INTEGER
        if (leftGroup !== rightGroup) return leftGroup - rightGroup
        const leftIndex = ROOMS.findIndex((item) => item.id === left.roomId)
        const rightIndex = ROOMS.findIndex((item) => item.id === right.roomId)
        const leftOrder = leftIndex < 0 ? Number.MAX_SAFE_INTEGER : leftIndex
        const rightOrder = rightIndex < 0 ? Number.MAX_SAFE_INTEGER : rightIndex
        return leftOrder - rightOrder || left.host.localeCompare(right.host)
      })
  }, [userAvailableRooms, telemetryRecords, configurations, roomSetpointConfigurations])

  const roomTelemetryById = useMemo(
    () =>
      Object.fromEntries(
        dashboardRooms.map((room) => [
          room.id,
          timeError
            ? null
            : buildRoomTelemetry(telemetryRecords, room.roomId, fromTs, toTs, room.mac),
        ]),
      ),
    [dashboardRooms, telemetryRecords, fromTs, toTs, timeError],
  )

  const latestTelemetryById = useMemo(
    () =>
      Object.fromEntries(
        dashboardRooms.map((room) => [
          room.id,
          buildRoomTelemetry(
            telemetryRecords,
            room.roomId,
            Number.NEGATIVE_INFINITY,
            Number.POSITIVE_INFINITY,
            room.mac,
          ),
        ]),
      ),
    [dashboardRooms, telemetryRecords],
  )

  const availableRooms = useMemo(() => {
    if (!roomAccessReady) return []

    return dashboardRooms
      .filter((room) =>
        hasRoomPermission(permissionAccess.permissions, room.mac, room.roomId),
      )
      .map((room) => ({
        ...room,
        label: room.roomId,
      }))
  }, [
    dashboardRooms,
    permissionAccess.permissions,
    roomAccessReady,
  ])

  useEffect(() => {
    if (availableRooms.some((item) => item.id === selectedRoomId)) return
    const nextRoom = availableRooms[0]
    setSelectedRoomId(nextRoom?.id ?? '')
  }, [availableRooms, selectedRoomId])

  const room =
    availableRooms.find((item) => item.id === selectedRoomId) ??
    availableRooms[0] ??
    null
  const telemetrySensorCount = useMemo(
    () =>
      Object.values(latestTelemetryById).reduce(
        (total, roomData) => total + (roomData?.series.length ?? 0),
        0,
      ),
    [latestTelemetryById],
  )

  const sourceData = room ? roomTelemetryById[room.id] : null
  const data = useMemo(() => {
    if (!sourceData || pendingChartEdits.length === 0) return sourceData

    const pendingByKey = new Map(
      pendingChartEdits.map((edit) => [edit.key, edit.newValue]),
    )
    const series = sourceData.series.map((item) => ({
      ...item,
      values: item.values.map((value, index) => {
        const metadata = item.pointMetadata?.[index]
        if (!metadata) return value
        const key = makeChartEditKey(
          room.mac,
          room.roomId,
          item.coil,
          metadata.timestamp,
          metadata.id,
        )
        return pendingByKey.get(key) ?? value
      }),
    }))
    const temperatureSeries = series.filter((item) => !item.isSetpoint)
    const measuredValues = (temperatureSeries.length > 0 ? temperatureSeries : series)
      .flatMap((item) => item.values)
    const latestIndex = sourceData.times.length - 1
    const previousHourIndex = Math.max(
      0,
      sourceData.times.findIndex(
        (timestamp) => timestamp >= sourceData.times[latestIndex] - HOUR,
      ),
    )
    const coilValues = series.map((item) => item.values[latestIndex])
    const trends = series.map(
      (item) => item.values[latestIndex] - item.values[previousHourIndex],
    )

    return {
      ...sourceData,
      series,
      coilValues,
      trends,
      stats: {
        avg: measuredValues.reduce((sum, value) => sum + value, 0) / measuredValues.length,
        min: Math.min(...measuredValues),
        max: Math.max(...measuredValues),
      },
    }
  }, [sourceData, pendingChartEdits, room])
  const isChartAdministrator = jwtClaims?.level === 'Administrator'
  const canEditChart =
    isChartAdministrator && hasChartRoomPermission(jwtClaims, room)

  useEffect(() => {
    setChartEditMode(false)
    setPendingChartEdits([])
  }, [room?.id])

  useEffect(() => {
    if (!canEditChart) {
      setChartEditMode(false)
      setPendingChartEdits([])
    }
  }, [canEditChart])

  const handleStageChartEdit = useCallback(
    ({ coilNo, index, newValue }) => {
      if (!chartEditMode || !canEditChart || chartSaving || !data || !room) return
      const series = data.series.find((item) => item.coil === coilNo)
      const metadata = series?.pointMetadata?.[index]
      const oldValue = series?.values[index]
      const savedConfiguration = roomSetpointConfigurations.find(
        (configuration) =>
          configuration.mac.trim().toUpperCase() === room?.mac.trim().toUpperCase(),
      )
      const savedRoom = savedConfiguration?.rooms.find(
        (item) => item.roomId.toLowerCase() === room?.roomId.toLowerCase(),
      )
      const configuredDevId = savedRoom?.coils.find(
        (coil) => coil.coilNo === coilNo,
      )?.deviceId
      const devId = metadata?.devId || configuredDevId || ''

      if (!metadata?.id || !devId) {
        notify(
          !metadata?.id
            ? 'Cannot edit this point because the telemetry response is missing its record _id.'
            : 'Cannot edit this point because dev_id is missing from telemetry and room configuration.',
          'warning',
        )
        return
      }
      if (
        !metadata ||
        !Number.isFinite(oldValue) ||
        !Number.isFinite(newValue)
      ) {
        return
      }

      const key = makeChartEditKey(
        room.mac,
        room.roomId,
        coilNo,
        metadata.timestamp,
        metadata.id,
      )
      setPendingChartEdits((current) => {
        const existing = current.find((edit) => edit.key === key)
        const nextEdit = {
          key,
          id: metadata.id,
          timestamp: metadata.timestamp,
          mac: metadata.mac || room.mac,
          devId,
          coilNo,
          oldValue: existing?.oldValue ?? metadata.oldValue ?? oldValue,
          newValue: Number(newValue.toFixed(2)),
        }
        return existing
          ? current.map((edit) => (edit.key === key ? nextEdit : edit))
          : [...current, nextEdit]
      })
    },
    [chartEditMode, canEditChart, chartSaving, data, room, roomSetpointConfigurations, notify],
  )

  const handleSaveChartEdits = useCallback(
    async (reason) => {
      if (!canEditChart || !room || pendingChartEdits.length === 0 || chartSaving) return
      const edits = pendingChartEdits.map((edit) => ({
        _id: edit.id,
        timestamp: edit.timestamp,
        ...getIntervalBounds(edit.timestamp, jwtClaims?.export_interval),
        dev_id: edit.devId,
        coil_no: edit.coilNo,
        old_value: edit.oldValue,
        new_value: edit.newValue,
      }))
      const batches = []
      for (let index = 0; index < edits.length; index += 500) {
        batches.push(edits.slice(index, index + 500))
      }

      setChartSaving(true)
      try {
        for (let index = 0; index < batches.length; index += 1) {
          setChartSaveProgress({ current: index + 1, total: batches.length })
          await updateChartData(authToken, {
            mac: room.mac,
            room: room.roomId,
            reason: reason.trim(),
            edits: batches[index],
          })
        }
        setPendingChartEdits([])
        setChartEditMode(false)
        notify(`Saved ${edits.length} chart data edit${edits.length === 1 ? '' : 's'}.`)
        setRefreshKey((key) => key + 1)
      } catch (error) {
        notify(
          error instanceof Error ? error.message : 'Unable to save chart edits.',
          'warning',
        )
      } finally {
        setChartSaving(false)
        setChartSaveProgress(null)
      }
    },
    [canEditChart, room, pendingChartEdits, jwtClaims, authToken, notify, chartSaving],
  )

  const coils = useMemo(() => {
    if (!data) return []
    return data.series
      .map((series, index) => ({
        index: series.coil,
        name: series.name,
        unit: series.unit,
        isSetpoint: series.isSetpoint,
        temp: data.coilValues[index],
        trend: data.trends[index],
      }))
  }, [data])
  const physicalCoils = coils.filter((coil) => !coil.isSetpoint)

  const activeRoomSetpoints = room
    ? setpoints[room.id] ?? getDefaultRoomSetpoints(room.roomId)
    : null
  const coilLimits =
    activeRoomSetpoints
      ? activeRoomSetpoints.groups[activeRoomSetpoints.activeGroup] ??
        getDefaultRoomSetpoints(room.roomId).groups[
          getDefaultRoomSetpoints(room.roomId).activeGroup
        ]
      : {}
  const coilSimulationConfigs = useMemo(() => {
    if (!room || !sourceData) return {}
    const normalizeMac = (value) => String(value ?? '').trim().toUpperCase()
    const normalizeRoom = (value) => {
      const roomId = String(value ?? '').trim().toLowerCase()
      return roomId.startsWith('room') ? roomId : `room${roomId}`
    }
    const setpointRoom = roomSetpointConfigurations
      .find((configuration) => normalizeMac(configuration.mac) === normalizeMac(room.mac))
      ?.rooms.find((item) => normalizeRoom(item.roomId) === normalizeRoom(room.roomId))
    const defrostConfiguration = defrostSettingsConfigurations.find(
      (configuration) => normalizeMac(configuration.mac) === normalizeMac(room.mac),
    )
    const defrostRoom = Array.isArray(defrostConfiguration?.rooms)
      ? defrostConfiguration.rooms.find(
          (item) => normalizeRoom(item.room) === normalizeRoom(room.roomId),
        )
      : null

    return Object.fromEntries(
      sourceData.series
        .filter((series) => !series.isSetpoint)
        .map((series) => {
          const metadataDevId = (series.pointMetadata ?? [])
            .find((point) => point.devId)?.devId
          const setpoint = setpointRoom?.coils.find(
            (coil) =>
              coil.coilNo === series.coil &&
              (!metadataDevId ||
                !coil.deviceId ||
                coil.deviceId === metadataDevId),
          )
          const deviceId = metadataDevId || setpoint?.deviceId || ''
          const defrostCoils = Array.isArray(defrostRoom?.coils)
            ? defrostRoom.coils
            : []
          const defrost = defrostCoils.find(
            (coil) =>
              (Number(coil?.coil_no) === series.coil &&
                (!deviceId ||
                  !coil?.dev_id ||
                  String(coil.dev_id).trim() === deviceId)) ||
              (deviceId &&
                String(coil?.dev_id ?? '').trim() === deviceId),
          )

          return [series.coil, { setpoint: setpoint ?? null, defrost: defrost ?? null }]
        }),
    )
  }, [defrostSettingsConfigurations, room, roomSetpointConfigurations, sourceData])

  const presetLabel = PRESETS.find((option) => option.id === preset)?.label ?? 'Custom'
  const rangeLabel = timeError
    ? 'Select a valid range'
    : `${formatRange(fromDate, toDate)} · ${formatDuration(spanMs)}`

  const permittedRooms = useMemo(
    () =>
      permittedRoomSetpointConfigurations.flatMap((configuration) =>
        configuration.rooms.map((room) => ({
          ...room,
          mac: configuration.mac,
          id: makeRoomKey(configuration.mac, room.roomId),
        })),
      ),
    [permittedRoomSetpointConfigurations],
  )
  const permittedRoomSetpoints = useMemo(
    () =>
      Object.fromEntries(
        permittedRooms.map((room) => [
          room.id,
          setpoints[room.id] ?? getDefaultRoomSetpoints(room.roomId),
        ]),
      ),
    [permittedRooms, setpoints],
  )

  const closeModal = useCallback(() => setModal(null), [])

  const handlePreset = useCallback(
    (presetId) => {
      const option = PRESETS.find((item) => item.id === presetId)
      if (!option) return
      setPreset(presetId)
      const anchor = nowMode
        ? Date.now()
        : (parseLocalInput(toInput)?.getTime() ?? Date.now())
      setFromInput(toLocalInput(new Date(anchor - option.hours * HOUR)))
      if (nowMode) setToInput(toLocalInput(new Date(anchor)))
    },
    [nowMode, toInput],
  )

  const handleFromChange = (value) => {
    setFromInput(value)
    setPreset('custom')
  }

  const handleToChange = (value) => {
    setToInput(value)
    setPreset('custom')
  }

  const handleNowToggle = () => {
    if (nowMode) {
      setToInput(toLocalInput(new Date(now)))
      setNowMode(false)
    } else {
      setToInput(toLocalInput(new Date()))
      setNowMode(true)
    }
  }

  const handleRefresh = useCallback(() => {
    if (telemetryLoading || configurations.length === 0) return
    setRefreshKey((key) => key + 1)
  }, [telemetryLoading, configurations.length])

  const handleSelectRoom = useCallback(
    (roomId) => {
      const selectedRoom = availableRooms.find((item) => item.id === roomId)
      if (!selectedRoom) return
      setSelectedRoomId(roomId)
    },
    [availableRooms],
  )

  const handleExport = useCallback(() => {
    if (!data) {
      notify('Fix the time range before exporting telemetry.', 'warning')
      return
    }
    exportRoomCsv(room, data)
    notify(`Exported ${data.times.length} readings for ${room.label} (${presetLabel} window).`)
  }, [data, room, notify, presetLabel])

  const handleExportAll = useCallback(async () => {
    if (timeError) {
      notify('Fix the time range before exporting telemetry.', 'warning')
      return
    }

    const roomsWithData = availableRooms.filter((item) => roomTelemetryById[item.id])
    if (roomsWithData.length === 0) {
      notify('No telemetry data is available in the selected time range.', 'warning')
      return
    }
    try {
      await exportAllRoomsExcel(roomsWithData, setpoints, roomTelemetryById)
      notify(`Exported readings for ${roomsWithData.length} room(s) in the selected time range to Excel.`)
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Unable to export room data to Excel.', 'warning')
    }
  }, [availableRooms, roomTelemetryById, setpoints, timeError, notify])

  const handleToggleSeries = useCallback((seriesId) => {
    setVisibleSeries((previous) => ({ ...previous, [seriesId]: !previous[seriesId] }))
  }, [])

  const handleFullscreen = useCallback(() => {
    const element = panelRef.current
    if (!element) return
    if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {})
      return
    }
    if (!element.requestFullscreen) {
      notify('Fullscreen is not available in this browser.', 'warning')
      return
    }
    element
      .requestFullscreen()
      .catch(() => notify('Fullscreen is not available in this browser.', 'warning'))
  }, [notify])

  const handleSaveSetpoints = (nextSetpoints, roomId) => {
    setSetpoints((current) => ({ ...current, ...nextSetpoints }))
    notify(
      roomId
        ? `${roomId} setpoints updated locally. The API was not changed.`
        : 'API setpoints restored locally for the displayed rooms.',
    )
  }

  const handlePersistSetpoints = useCallback(
    async (payload) => {
      await saveRoomSetpointsRequest(authToken, payload)
      setSetpoints((current) => applySavedSetpointPayload(current, payload))
      setRoomSetpointConfigurations((current) =>
        applySavedSetpointConfiguration(current, payload),
      )
      notify(
        Array.isArray(payload.coils)
          ? `${payload.room} setpoints saved to the server.`
          : `${payload.room} Coil ${payload.coil_no} setpoint saved to the server.`,
      )
    },
    [authToken, notify],
  )

  const handleSaveRoomName = useCallback(
    async (mac, currentRoomId, nextRoomId) => {
      const roomConfiguration = roomSetpointConfigurations.find(
        (configuration) =>
          configuration.mac.trim().toUpperCase() === mac.trim().toUpperCase(),
      )
      if (!roomConfiguration) {
        throw new Error(`Room settings for ${currentRoomId} are unavailable.`)
      }

      const normalizedNextRoomId = nextRoomId.trim().toLowerCase()
      if (!normalizedNextRoomId) {
        throw new Error('Room ID cannot be empty.')
      }
      if (
        roomConfiguration.rooms.some(
          (room) =>
            room.roomId !== currentRoomId &&
            room.roomId.trim().toLowerCase() === normalizedNextRoomId,
        )
      ) {
        throw new Error(`Room ID "${nextRoomId}" already exists on this host.`)
      }

      let roomWasFound = false
      const settings = roomSetpointConfigurations.map((configuration) => {
        if (!configuration.source || !Array.isArray(configuration.source.rooms)) {
          throw new Error(`Room settings for ${currentRoomId} are unavailable.`)
        }

        return {
          ...configuration.source,
          rooms: configuration.source.rooms.map((room) => {
            const isTarget =
              configuration.mac.trim().toUpperCase() === mac.trim().toUpperCase() &&
              typeof room.room === 'string' &&
              room.room.trim().toLowerCase() === currentRoomId.toLowerCase()
            if (!isTarget) return room
            roomWasFound = true
            return { ...room, room: normalizedNextRoomId }
          }),
        }
      })

      if (!roomWasFound) {
        throw new Error(`Room ${currentRoomId} could not be found.`)
      }

      await saveRoomsRequest(authToken, settings)

      const savedConfiguration = settings.find(
        (configuration) =>
          configuration.mac.trim().toUpperCase() === mac.trim().toUpperCase(),
      )
      setRoomSetpointConfigurations((current) =>
        current.map((configuration) =>
          configuration.mac.trim().toUpperCase() !== mac.trim().toUpperCase()
            ? configuration
            : {
                ...configuration,
                source: savedConfiguration,
                rooms: configuration.rooms.map((room) =>
                  room.roomId.trim().toLowerCase() === currentRoomId.toLowerCase()
                    ? { ...room, roomId: normalizedNextRoomId }
                    : room,
                ),
              },
        ),
      )
      setSetpoints((current) => {
        const oldKey = makeRoomKey(mac, currentRoomId)
        const nextKey = makeRoomKey(mac, normalizedNextRoomId)
        if (oldKey === nextKey || !current[oldKey]) return current
        const { [oldKey]: oldSetpoints, ...remainingSetpoints } = current
        return { ...remainingSetpoints, [nextKey]: oldSetpoints }
      })
      notify(
        `${currentRoomId} renamed to ${normalizedNextRoomId}. Update room permissions to grant access to the new ID.`,
        'warning',
      )
    },
    [authToken, notify, roomSetpointConfigurations],
  )

  const startDefrost = useCallback(
    (coilIndex, options = {}) => {
      if (!room) return
      const key = `${room.id}-${coilIndex}`
      if (defrosting[key]) return

      setDefrosting((previous) => ({ ...previous, [key]: true }))
      if (!options.silent) {
        notify(`Manual defrost started · ${room.roomId} / Coil ${coilIndex}.`, 'info')
      }

      window.clearTimeout(defrostTimers.current[key])
      defrostTimers.current[key] = window.setTimeout(() => {
        setDefrosting((previous) => ({ ...previous, [key]: false }))
        notify(`Defrost complete · ${room.roomId} / Coil ${coilIndex}.`, 'success')
      }, 12_000)
    },
    [room, defrosting, notify],
  )

  const startAllDefrost = () => {
    if (!room) return
    const inactive = physicalCoils.filter((coil) => !defrosting[`${room.id}-${coil.index}`])
    if (inactive.length === 0) return
    inactive.forEach((coil) => startDefrost(coil.index, { silent: true }))
    notify(
      `Manual defrost started for ${inactive.length} coil${
        inactive.length > 1 ? 's' : ''
      } · ${room.roomId}.`,
      'info',
    )
  }

  const handleSignOut = useCallback(({ sessionExpired = false } = {}) => {
    closeModal()
    window.clearTimeout(toastTimer.current)
    setToast(null)
    setAuthToken('')
    setCurrentUsername('')
    setUsers([])
    setUserAvailableRooms([])
    setUsersProfileKey('')
    setUsersLoading(false)
    setUsersError('')
    setConfigurations([])
    setConfigurationLoading(false)
    setConfigurationError('')
    setRoomSetpointConfigurations([])
    setRoomSetpointsLoading(false)
    setRoomSetpointsError('')
    setTelemetryRecords([])
    setTelemetryLoading(false)
    setTelemetryError('')
    try {
      window.localStorage.removeItem(AUTH_TOKEN_KEY)
      window.localStorage.removeItem(AUTH_USERNAME_KEY)
      window.sessionStorage.removeItem(AUTH_TOKEN_KEY)
      window.sessionStorage.removeItem(AUTH_USERNAME_KEY)
      setAuthStorageError(
        sessionExpired ? 'Your session has expired. Please sign in again.' : '',
      )
    } catch {
      setAuthStorageError('Unable to clear the saved login session from this browser.')
    }
  }, [closeModal])

  const sessionExpiryHandled = useRef(false)
  const handleSessionExpired = useCallback(() => {
    if (sessionExpiryHandled.current) return
    sessionExpiryHandled.current = true
    window.alert('Your session has expired. Please sign in again.')
    handleSignOut({ sessionExpired: true })
  }, [handleSignOut])

  useEffect(() => {
    if (!authToken || tokenExpiration === null) return undefined

    const expiresAt = tokenExpiration * 1000
    let timer
    const checkExpiration = () => {
      window.clearTimeout(timer)
      const remaining = expiresAt - Date.now()
      if (remaining <= 0) {
        handleSessionExpired()
        return
      }
      timer = window.setTimeout(checkExpiration, Math.min(remaining, MAX_TIMEOUT))
    }

    checkExpiration()
    window.addEventListener('focus', checkExpiration)
    document.addEventListener('visibilitychange', checkExpiration)

    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('focus', checkExpiration)
      document.removeEventListener('visibilitychange', checkExpiration)
    }
  }, [authToken, tokenExpiration, handleSessionExpired])

  const handleSignIn = useCallback(
    async (credentials) => {
      const token = await authenticate(credentials)
      try {
        window.localStorage.setItem(AUTH_TOKEN_KEY, token)
        window.localStorage.setItem(AUTH_USERNAME_KEY, credentials.username.trim())
      } catch {
        try {
          window.localStorage.removeItem(AUTH_TOKEN_KEY)
          window.localStorage.removeItem(AUTH_USERNAME_KEY)
          window.sessionStorage.removeItem(AUTH_TOKEN_KEY)
          window.sessionStorage.removeItem(AUTH_USERNAME_KEY)
        } catch {
          setAuthStorageError('Unable to clear an incomplete login session from this browser.')
        }
        throw new Error('Unable to save the login session in this browser.')
      }

      setAuthToken(token)
      sessionExpiryHandled.current = false
      setCurrentUsername(credentials.username.trim())
      setAuthStorageError('')
      setRuntimeErrorNotice('')
      setUsers([])
      setUserAvailableRooms([])
      setUsersProfileKey('')
      setConfigurations([])
      setConfigurationError('')
      setRoomSetpointConfigurations([])
      setRoomSetpointsError('')
      setSetpoints(DEFAULT_SETPOINTS)
      setTelemetryRecords([])
      setTelemetryLoading(false)
      setTelemetryError('')
      setRefreshKey(0)
      lastRefreshKey.current = 0
      setNowMode(true)
      setToInput(toLocalInput(new Date()))
      setModal('homeImages')
      notify(`Welcome, ${credentials.username}. Dashboard is ready.`)
    },
    [notify],
  )

  const handleAddImages = useCallback(
    async (files) => {
      if (!authToken) return
      const file = files[0]
      if (!file) return
      try {
        await saveNewsFeedImage(authToken, file)
      } catch (error) {
        notify(error instanceof Error ? error.message : 'Unable to save the News Feed image.', 'warning')
        return
      }

      try {
        await refreshGallery()
      } catch {
        setGalleryLoading(false)
        notify('Images were saved, but the gallery could not be refreshed.', 'warning')
        return
      }
      notify(
        'Home popup updated with the new News Feed image.',
      )
    },
    [authToken, refreshGallery, notify],
  )

  if (!isAuthenticated) {
    return (
      <LoginScreen
        onLogin={handleSignIn}
        notice={authStorageError || runtimeErrorNotice}
      />
    )
  }

  return (
    <div className="flex min-h-screen flex-col xl:h-screen xl:min-h-0 xl:overflow-hidden">
      <Header
        activeModal={modal}
        isAdministrator={isAdministrator}
        onHome={() => setModal('homeImages')}
        onOpenModal={setModal}
        onLogout={() => setModal('logout')}
      />

      <div className="flex flex-1 flex-col gap-3 p-3 sm:p-4 xl:min-h-0 xl:flex-row xl:gap-3 xl:p-3">
        <Sidebar
          currentUsername={currentUsername}
          rooms={availableRooms}
          selectedRoomId={room?.id ?? ''}
          onSelectRoom={handleSelectRoom}
          presets={PRESETS}
          preset={preset}
          onPreset={handlePreset}
          fromInput={fromInput}
          toInput={toInputValue}
          nowMode={nowMode}
          onFromChange={handleFromChange}
          onToChange={handleToChange}
          onNowToggle={handleNowToggle}
          onRefresh={handleRefresh}
          onExport={handleExport}
          onExportAll={handleExportAll}
          isRefreshing={telemetryLoading}
          timeError={timeError}
          telemetryError={telemetryError}
          telemetryLoading={telemetryLoading}
          telemetrySensorCount={telemetrySensorCount}
          roomEmptyMessage={roomEmptyMessage}
        />

        {room ? (
          <MonitoringPanel
            room={room}
            coilLimits={coilLimits}
            data={data}
            dataError={telemetryError}
            timeError={timeError}
            presetLabel={presetLabel}
            rangeLabel={rangeLabel}
            isRefreshing={telemetryLoading}
            visibleSeries={visibleSeries}
            onToggleSeries={handleToggleSeries}
            showGrid={showGrid}
            showDefrost={showDefrost}
            onToggleGrid={() => setShowGrid((value) => !value)}
            onToggleDefrost={() => setShowDefrost((value) => !value)}
            onExport={handleExport}
            onRefresh={handleRefresh}
            onFullscreen={handleFullscreen}
            onOpenSetpoint={() => setModal('setpoint')}
            panelRef={panelRef}
            coils={coils}
            defrosting={defrosting}
            isChartAdministrator={isChartAdministrator}
            canEditChart={canEditChart}
            chartEditMode={chartEditMode}
            pendingChartEdits={pendingChartEdits}
            chartSaving={chartSaving}
            chartSaveProgress={chartSaveProgress}
            coilSimulationConfigs={coilSimulationConfigs}
            simulationSettingsLoading={roomSetpointsLoading || defrostSettingsLoading}
            simulationSettingsError={[roomSetpointsError, defrostSettingsError]
              .filter(Boolean)
              .join(' ')}
            onChartEditModeChange={setChartEditMode}
            onStageChartEdit={handleStageChartEdit}
            onUndoChartEdit={() =>
              setPendingChartEdits((current) => current.slice(0, -1))
            }
            onCancelChartEdits={() => {
              setPendingChartEdits([])
              setChartEditMode(false)
            }}
            onSaveChartEdits={handleSaveChartEdits}
          />
        ) : (
          <section
            role="status"
            className="flex min-h-[320px] flex-1 items-center justify-center rounded-xl border border-scada-border bg-scada-sidebar px-4 text-center text-[12px] text-slate-400"
          >
            {roomEmptyMessage}
          </section>
        )}
      </div>

      <footer className="hidden shrink-0 items-center justify-between px-4 pb-2 text-[9px] text-slate-500 md:flex">
        <span>© 2026 Dixell(Asia) Co.,Ltd</span>
      </footer>

      {isAdministrator && (
        <UserManagementModal
          open={modal === 'users'}
          onClose={closeModal}
          onAddImages={handleAddImages}
          imageCount={gallery.length}
          users={users}
          availableRooms={userAvailableRooms}
          token={authToken}
          currentUsername={currentUsername}
          onReloadUsers={() => setUsersReloadKey((key) => key + 1)}
          onNotify={notify}
          usersLoading={usersLoading}
          usersError={usersError}
        />
      )}
      <HomeImageModal
        open={modal === 'homeImages'}
        images={gallery}
        loading={galleryLoading}
        onClose={closeModal}
      />
      <SetpointModal
        open={modal === 'setpoint'}
        onClose={closeModal}
        rooms={permittedRooms}
        loading={roomSetpointsLoading}
        error={roomSetpointsError}
        onRetry={() => setRoomSetpointsReloadKey((key) => key + 1)}
        setpoints={permittedRoomSetpoints}
        onSave={handleSaveSetpoints}
        onSaveRoomName={handleSaveRoomName}
        onPersistRoom={handlePersistSetpoints}
      />
      <DefrostSettingsModal
        open={modal === 'defrostSettings'}
        onClose={closeModal}
        rooms={permittedRooms}
        token={authToken}
      />
      {isAdministrator && (
        <SystemLogsModal
          open={modal === 'systemLogs'}
          onClose={closeModal}
          token={authToken}
          isAdministrator={isAdministrator}
        />
      )}
      {room && (
        <DefrostModal
          open={modal === 'defrost'}
          onClose={closeModal}
          room={room}
          coils={physicalCoils}
          defrosting={defrosting}
          onStart={startDefrost}
          onStartAll={startAllDefrost}
          setpoints={setpoints}
        />
      )}
      <LogoutModal
        open={modal === 'logout'}
        onClose={closeModal}
        onConfirm={() => handleSignOut()}
      />

      <Toast key={toast?.id} toast={toast} onClose={() => setToast(null)} />
    </div>
  )
}
