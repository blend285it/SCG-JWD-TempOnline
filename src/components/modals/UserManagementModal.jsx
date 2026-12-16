import { useState } from 'react'
import {
  Check,
  ImagePlus,
  Pencil,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  UserRoundPlus,
  UsersRound,
  X,
} from 'lucide-react'
import Modal from '../Modal'
import {
  changeOwnPassword,
  createUser,
  deleteUser,
  updateUser as updateUserRequest,
} from '../../lib/auth'

const EXPORT_LIMITS = ['Unlimited', '30D', '60D', '90D', '120D']
const EXPORT_INTERVALS = ['5min', '10min', '15min', '30min', '1hr', '2 hr']

function normalizeExportInterval(value) {
  const interval = String(value ?? '15min').trim()
  const legacyValues = {
    '1hour': '1hr',
    '2hour': '2 hr',
  }
  return legacyValues[interval.toLowerCase()] ?? interval
}

function normalizePermissionMap(value) {
  if (typeof value === 'string') {
    try {
      value = JSON.parse(value)
    } catch {
      return {}
    }
  }
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {}
}

function getRoomKey(mac, room) {
  return `${mac.trim().toUpperCase()}::${room.trim().toLowerCase()}`
}

function createRoomGroups(availableRooms, user) {
  const savedRooms = new Map(
    (user?.roomsDetail ?? []).map((room) => [
      getRoomKey(room.mac, room.room),
      room.allowed === true,
    ]),
  )
  const roomPermission = normalizePermissionMap(user?.roomPermission)

  return availableRooms.map((configuration) => {
    const grantedRooms = Object.entries(roomPermission).find(
      ([mac]) => mac.trim().toUpperCase() === configuration.mac.trim().toUpperCase(),
    )?.[1]
    const grantedSet = new Set(
      Array.isArray(grantedRooms)
        ? grantedRooms.map((room) => String(room).trim().toLowerCase())
        : [],
    )

    return {
      mac: configuration.mac,
      rooms: configuration.rooms.map((room) => {
        const key = getRoomKey(configuration.mac, room.room)
        return {
          ...room,
          allowed: savedRooms.has(key)
            ? savedRooms.get(key)
            : grantedSet.has(room.room.trim().toLowerCase()),
        }
      }),
    }
  })
}

function makeForm(availableRooms, user = null) {
  return {
    username: user?.username ?? '',
    password: '',
    name: user?.name ?? '',
    level: user?.level ?? 'User',
    export_limit: user?.exportLimit ?? 'Unlimited',
    export_interval: normalizeExportInterval(user?.exportInterval),
    is_active: user ? user.isActive : true,
    roomPermissions: createRoomGroups(availableRooms, user),
  }
}

function getGrantedRooms(user, availableRooms) {
  if (user.level?.toLowerCase() === 'administrator') {
    const configuredRooms = availableRooms.flatMap((configuration) =>
      configuration.rooms.map((room) => ({
        room: room.room,
      })),
    )
    if (configuredRooms.length > 0) return configuredRooms
    if (user.roomsDetail?.length) {
      return user.roomsDetail.map((room) => ({
        room: room.room,
      }))
    }
    return Object.values(normalizePermissionMap(user.roomPermission)).flatMap((rooms) =>
      Array.isArray(rooms)
        ? rooms.map((room) => ({ room: String(room) }))
        : [],
    )
  }

  if (user.roomsDetail?.length) {
    return user.roomsDetail
      .filter((room) => room.allowed)
      .map((room) => ({ room: room.room }))
  }

  return Object.values(normalizePermissionMap(user.roomPermission)).flatMap((rooms) =>
    Array.isArray(rooms)
      ? rooms.map((room) => ({ room: String(room) }))
      : [],
  )
}

function getUniqueRoomIds(rooms) {
  const uniqueRooms = new Map()
  rooms.forEach(({ room }) => {
    const roomId = room.trim()
    if (roomId) uniqueRooms.set(roomId.toLowerCase(), roomId)
  })
  return [...uniqueRooms.values()]
}

function TextField({ label, value, onChange, type = 'text', required, readOnly, autoComplete }) {
  return (
    <label className="block min-w-0">
      <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-slate-500">
        {label}{required ? ' *' : ''}
      </span>
      <input
        type={type}
        value={value}
        onChange={onChange}
        required={required}
        readOnly={readOnly}
        autoComplete={autoComplete}
        className={`h-9 w-full rounded-md border px-2.5 text-xs outline-none transition focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 ${
          readOnly
            ? 'border-slate-200 bg-slate-100 text-slate-500'
            : 'border-slate-300 bg-white text-slate-800'
        }`}
      />
    </label>
  )
}

export default function UserManagementModal({
  open,
  onClose,
  onAddImages,
  imageCount,
  users = [],
  availableRooms = [],
  usersLoading = false,
  usersError = '',
  token,
  currentUsername = '',
  onReloadUsers,
  onNotify,
}) {
  const [form, setForm] = useState(null)
  const [editingUsername, setEditingUsername] = useState('')
  const [formError, setFormError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleteError, setDeleteError] = useState('')
  const [deleting, setDeleting] = useState(false)
  const [passwordChange, setPasswordChange] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  })
  const [passwordChangeError, setPasswordChangeError] = useState('')
  const [changingPassword, setChangingPassword] = useState(false)
  const hostRooms = availableRooms
  const isEditing = Boolean(editingUsername)
  const permissionRooms =
    form?.roomPermissions.flatMap((host) =>
      host.rooms.map((room) => ({ ...room, mac: host.mac })),
    ) ?? []
  const formIsAdministrator = form?.level.toLowerCase() === 'administrator'
  const allRoomsSelected =
    permissionRooms.length > 0 &&
    (formIsAdministrator || permissionRooms.every((room) => room.allowed))
  const anyRoomSelected = permissionRooms.some((room) => room.allowed)

  const startCreate = () => {
    setEditingUsername('')
    setForm(makeForm(hostRooms))
    setFormError('')
  }

  const startEdit = (user) => {
    setEditingUsername(user.username)
    setForm(makeForm(hostRooms, user))
    setFormError('')
  }

  const closeForm = () => {
    if (submitting) return
    setForm(null)
    setEditingUsername('')
    setFormError('')
  }

  const handleClose = () => {
    if (form) {
      closeForm()
      return
    }
    setDeleteTarget(null)
    onClose()
  }

  const updateFormField = (field, value) => {
    setForm((previous) => ({ ...previous, [field]: value }))
  }

  const handlePasswordChange = async (event) => {
    event.preventDefault()
    if (passwordChange.newPassword !== passwordChange.confirmPassword) {
      const message = 'New password and confirmation do not match.'
      setPasswordChangeError(message)
      onNotify?.(message, 'warning')
      return
    }

    setChangingPassword(true)
    setPasswordChangeError('')
    try {
      const message = await changeOwnPassword(token, passwordChange)
      setPasswordChange({ currentPassword: '', newPassword: '', confirmPassword: '' })
      onNotify?.(message, 'success')
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to change password.'
      setPasswordChangeError(message)
      onNotify?.(message, 'warning')
    } finally {
      setChangingPassword(false)
    }
  }

  const updateRoomAccess = (mac, roomId, allowed) => {
    setForm((previous) => ({
      ...previous,
      roomPermissions: previous.roomPermissions.map((group) =>
        group.mac === mac
          ? {
              ...group,
              rooms: group.rooms.map((room) =>
                room.room === roomId ? { ...room, allowed } : room,
              ),
            }
          : group,
      ),
    }))
  }

  const setAllRoomAccess = (allowed) => {
    setForm((previous) => ({
      ...previous,
      roomPermissions: previous.roomPermissions.map((group) => ({
        ...group,
        rooms: group.rooms.map((room) => ({ ...room, allowed })),
      })),
    }))
  }

  const handleImageSelection = (event) => {
    const files = Array.from(event.target.files ?? [])
    event.target.value = ''
    const validFiles = files.filter((file) => file.type.startsWith('image/'))
    if (validFiles.length !== files.length) {
      onNotify?.('Non-image files were skipped. Select image files only.', 'warning')
    }
    if (validFiles.length > 0) onAddImages(validFiles)
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (!form) return

    const username = form.username.trim()
    if (!username || (!isEditing && !form.password)) {
      const message = 'Username and password are required.'
      setFormError(message)
      onNotify?.(message, 'warning')
      return
    }

    const isAdministrator = form.level.toLowerCase() === 'administrator'
    const roomPermission = Object.fromEntries(
      form.roomPermissions.map((group) => [
        group.mac,
        group.rooms
          .filter((room) => isAdministrator || room.allowed)
          .map((room) => room.room),
      ]),
    )
    const commonFields = {
      username,
      name: form.name.trim(),
      level: form.level,
      export_limit: form.export_limit,
      export_interval: form.export_interval,
      is_active: form.is_active,
    }
    const body = isEditing
      ? {
          ...commonFields,
          ...(form.password ? { password: form.password } : {}),
          rooms_detail: form.roomPermissions.flatMap((group) =>
            group.rooms.map((room) => ({
              mac: group.mac,
              room: room.room,
              fullName: room.fullName,
              group: room.group,
              allowed: isAdministrator || room.allowed,
            })),
          ),
        }
      : {
          ...commonFields,
          password: form.password,
          room_permission: roomPermission,
        }

    setSubmitting(true)
    setFormError('')
    try {
      const message = isEditing
        ? await updateUserRequest(token, body)
        : await createUser(token, body)
      setForm(null)
      setEditingUsername('')
      onNotify?.(message, 'success')
      onReloadUsers?.()
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to save user.'
      setFormError(message)
      onNotify?.(message, 'warning')
    } finally {
      setSubmitting(false)
    }
  }

  const requestDelete = (user) => {
    setDeleteTarget(user)
    setDeleteError('')
  }

  const confirmDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    setDeleteError('')
    try {
      const message = await deleteUser(token, deleteTarget.username)
      setDeleteTarget(null)
      onNotify?.(message, 'success')
      onReloadUsers?.()
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to delete user.'
      setDeleteError(message)
      onNotify?.(message, 'warning')
    } finally {
      setDeleting(false)
    }
  }

  const currentUser = users.find(
    (user) =>
      user.username.trim().toLowerCase() === currentUsername.trim().toLowerCase(),
  )
  const isAdministrator = currentUser?.level?.trim().toLowerCase() === 'administrator'
  const visibleUsers = isAdministrator
    ? users
    : users.filter(
        (user) =>
          user.username.trim().toLowerCase() === currentUsername.trim().toLowerCase(),
      )

  return (
    <>
      <Modal
        open={open}
        onClose={handleClose}
        icon={form ? (isEditing ? Pencil : UserRoundPlus) : UsersRound}
        title={form ? (isEditing ? 'Edit user' : 'Add user') : 'User management'}
        subtitle={
          form
            ? 'Account settings and room permissions by host'
            : 'Manage accounts, exports, status, and room access'
        }
        size="max-w-6xl"
        footer={
          form ? (
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={closeForm}
                disabled={submitting}
                className="rounded-lg border border-scada-border bg-scada-card px-3 py-2 text-[11px] font-medium text-slate-300 transition hover:bg-scada-border disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                form="user-management-form"
                disabled={submitting}
                className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-2 text-[11px] font-semibold text-white transition hover:bg-sky-500 disabled:cursor-wait disabled:opacity-60"
              >
                <Check className="h-3.5 w-3.5" />
                {submitting ? 'Saving…' : isEditing ? 'Save changes' : 'Create user'}
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[10px] text-slate-400">
                {usersLoading ? 'Loading users…' : `${visibleUsers.length} accounts`} · {imageCount}{' '}
                {imageCount === 1 ? 'image' : 'images'} saved
              </span>
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-scada-border bg-scada-card px-3 py-1.5 text-[11px] font-medium text-slate-300 transition hover:bg-scada-border hover:text-white"
              >
                Close
              </button>
            </div>
          )
        }
      >
        {form ? (
          <form id="user-management-form" onSubmit={handleSubmit} className="space-y-4">
            {formError && (
              <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {formError}
              </p>
            )}

            <section className="rounded-xl border border-slate-200 bg-white p-4">
              <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-700">
                Account details
              </h3>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <TextField
                  label="Username"
                  value={form.username}
                  required
                  readOnly={isEditing}
                  autoComplete="username"
                  onChange={(event) => updateFormField('username', event.target.value)}
                />
                <TextField
                  label={isEditing ? 'New password (optional)' : 'Password'}
                  type="password"
                  value={form.password}
                  required={!isEditing}
                  autoComplete="new-password"
                  onChange={(event) => updateFormField('password', event.target.value)}
                />
                <TextField
                  label="Name"
                  value={form.name}
                  onChange={(event) => updateFormField('name', event.target.value)}
                />
                <label className="block min-w-0">
                  <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                    Level
                  </span>
                  <select
                    value={form.level}
                    onChange={(event) => updateFormField('level', event.target.value)}
                    className="h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 text-xs text-slate-800 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20"
                  >
                    {[...new Set(['Administrator', 'User', form.level])].map((level) => (
                      <option key={level} value={level}>{level}</option>
                    ))}
                  </select>
                </label>
                <label className="block min-w-0">
                  <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                    Export limit
                  </span>
                  <select
                    value={form.export_limit}
                    onChange={(event) => updateFormField('export_limit', event.target.value)}
                    className="h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 text-xs text-slate-800 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20"
                  >
                    {[...new Set([...EXPORT_LIMITS, form.export_limit].filter(Boolean))].map((limit) => (
                      <option key={limit} value={limit}>{limit}</option>
                    ))}
                  </select>
                </label>
                <label className="block min-w-0">
                  <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                    Export interval
                  </span>
                  <select
                    value={form.export_interval}
                    onChange={(event) => updateFormField('export_interval', event.target.value)}
                    className="h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 text-xs text-slate-800 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20"
                  >
                    {[...new Set([...EXPORT_INTERVALS, form.export_interval].filter(Boolean))].map((interval) => (
                      <option key={interval} value={interval}>{interval}</option>
                    ))}
                  </select>
                </label>
                <label className="flex min-h-9 items-center justify-between gap-3 rounded-md border border-slate-200 bg-slate-50 px-3">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-600">
                    Account status
                  </span>
                  <span className="inline-flex items-center gap-2 text-xs font-medium text-slate-700">
                    {form.is_active ? 'Active' : 'Inactive'}
                    <input
                      type="checkbox"
                      role="switch"
                      checked={form.is_active}
                      onChange={(event) => updateFormField('is_active', event.target.checked)}
                      className="h-4 w-4 accent-emerald-600"
                    />
                  </span>
                </label>
              </div>
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="mb-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  Room permissions
                </h3>
                <p className="mt-1 text-[10px] text-slate-500">
                  Select the rooms this user can access.
                </p>
              </div>

              {form.roomPermissions.length === 0 ? (
                <p className="rounded-lg bg-slate-50 px-3 py-5 text-center text-xs text-slate-500">
                  No available hosts or rooms were returned by the API.
                </p>
              ) : (
                <div className="rounded-lg border border-slate-200 p-3">
                  <div className="mb-3 flex flex-wrap items-center justify-end gap-3">
                    <label className="inline-flex items-center gap-1.5 text-[10px] font-medium text-slate-600">
                      <input
                        type="checkbox"
                        checked={allRoomsSelected}
                        disabled={formIsAdministrator || permissionRooms.length === 0}
                        onChange={(event) => setAllRoomAccess(event.target.checked)}
                        className="h-3.5 w-3.5 accent-sky-600"
                      />
                      Select all
                    </label>
                    <button
                      type="button"
                      onClick={() => setAllRoomAccess(false)}
                      disabled={formIsAdministrator || !anyRoomSelected}
                      className="text-[10px] font-semibold text-slate-500 underline-offset-2 hover:text-slate-800 hover:underline disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      Clear all
                    </button>
                  </div>

                  {formIsAdministrator && (
                    <p className="mb-2 text-[10px] font-medium text-sky-700">
                      Administrators automatically have access to every room.
                    </p>
                  )}

                  <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
                    {permissionRooms.map((room) => (
                      <label
                        key={getRoomKey(room.mac, room.room)}
                        className={`flex cursor-pointer items-center gap-2 rounded-md border px-2.5 py-2 transition ${
                          formIsAdministrator || room.allowed
                            ? 'border-sky-200 bg-sky-50'
                            : 'border-slate-200 bg-slate-50 hover:border-slate-300'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={formIsAdministrator || room.allowed}
                          disabled={formIsAdministrator}
                          onChange={(event) =>
                            updateRoomAccess(room.mac, room.room, event.target.checked)
                          }
                          className="h-3.5 w-3.5 shrink-0 accent-sky-600"
                        />
                        <span className="block truncate text-[10px] font-semibold text-slate-700">
                          {room.room}
                        </span>
                      </label>
                    ))}
                  </div>
                </div>
              )}
            </section>
          </form>
        ) : (
          <div className="space-y-3">
            <section className="rounded-xl border border-slate-200 bg-white p-3 text-slate-800 shadow-lg sm:p-4">
              <div className="mb-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-sky-900">
                  Change your password
                </h3>
                <p className="mt-0.5 text-[10px] text-slate-500">
                  Verify your current password before choosing a new one.
                </p>
              </div>
              <form onSubmit={handlePasswordChange} className="space-y-3">
                {passwordChangeError && (
                  <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11px] text-red-700">
                    {passwordChangeError}
                  </p>
                )}
                <div className="grid gap-3 sm:grid-cols-3">
                  <TextField
                    label="Current password"
                    type="password"
                    value={passwordChange.currentPassword}
                    required
                    autoComplete="current-password"
                    onChange={(event) =>
                      setPasswordChange((previous) => ({
                        ...previous,
                        currentPassword: event.target.value,
                      }))
                    }
                  />
                  <TextField
                    label="New password"
                    type="password"
                    value={passwordChange.newPassword}
                    required
                    autoComplete="new-password"
                    onChange={(event) =>
                      setPasswordChange((previous) => ({
                        ...previous,
                        newPassword: event.target.value,
                      }))
                    }
                  />
                  <TextField
                    label="Confirm new password"
                    type="password"
                    value={passwordChange.confirmPassword}
                    required
                    autoComplete="new-password"
                    onChange={(event) =>
                      setPasswordChange((previous) => ({
                        ...previous,
                        confirmPassword: event.target.value,
                      }))
                    }
                  />
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={changingPassword}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-2 text-[10px] font-semibold text-white transition hover:bg-sky-500 disabled:cursor-wait disabled:opacity-60"
                  >
                    <Check className="h-3.5 w-3.5" />
                    {changingPassword ? 'Changing password…' : 'Change password'}
                  </button>
                </div>
              </form>
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-3 text-slate-800 shadow-lg sm:p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-sky-900">
                    User accounts
                  </h3>
                  <p className="mt-0.5 text-[10px] text-slate-500">
                    {isAdministrator
                      ? 'User details and granted rooms are loaded from the users API.'
                      : 'Your account details are read-only.'}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {isAdministrator && (
                    <>
                      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-sky-700/70 bg-sky-950/60 px-3 py-2 text-[10px] font-semibold text-sky-200 transition hover:bg-sky-900">
                        <ImagePlus className="h-3.5 w-3.5" />
                        Add image News Feeds
                        <input
                          type="file"
                          accept="image/*"
                          multiple
                          onChange={handleImageSelection}
                          className="sr-only"
                        />
                      </label>
                      <button
                        type="button"
                        onClick={startCreate}
                        disabled={usersLoading}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-2 text-[10px] font-semibold text-white transition hover:bg-sky-500 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Add user
                      </button>
                    </>
                  )}
                </div>
              </div>

              {usersError && (
                <div
                  role="alert"
                  className="mb-3 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11px] text-red-700"
                >
                  <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span className="flex-1">{usersError}</span>
                  <button
                    type="button"
                    onClick={onReloadUsers}
                    disabled={usersLoading}
                    className="inline-flex shrink-0 items-center gap-1 font-semibold underline underline-offset-2 disabled:opacity-50"
                  >
                    <RefreshCw className="h-3 w-3" />
                    Retry
                  </button>
                </div>
              )}
              {!currentUsername && (
                <p className="mb-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[10px] text-amber-800">
                  Current login username is unavailable; delete actions are disabled to protect the active account.
                </p>
              )}

              {usersLoading ? (
                <p role="status" className="rounded-lg bg-slate-50 px-3 py-8 text-center text-xs text-slate-500">
                  Loading users…
                </p>
              ) : visibleUsers.length === 0 ? (
                <p role="status" className="rounded-lg bg-slate-50 px-3 py-8 text-center text-xs text-slate-500">
                  {isAdministrator
                    ? 'No users were returned by the service.'
                    : 'No profile was returned for the logged-in account.'}
                </p>
              ) : (
                <div className="overflow-x-auto rounded-lg border border-slate-200">
                  <table className="w-full min-w-[1050px] border-collapse text-left text-[10px]">
                    <thead className="bg-slate-100 text-[9px] uppercase tracking-wider text-slate-500">
                      <tr>
                        <th className="px-3 py-2.5">Username</th>
                        <th className="px-3 py-2.5">Name</th>
                        <th className="px-3 py-2.5">Level</th>
                        <th className="px-3 py-2.5">Export limit</th>
                        <th className="px-3 py-2.5">Interval</th>
                        <th className="px-3 py-2.5">Status</th>
                        <th className="px-3 py-2.5">Room permissions</th>
                        {isAdministrator && <th className="px-3 py-2.5 text-right">Actions</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {visibleUsers.map((user) => {
                        const grantedRooms = getGrantedRooms(user, availableRooms)
                        const isCurrentUser =
                          currentUsername.trim().toLowerCase() === user.username.trim().toLowerCase()
                        return (
                          <tr key={user.id} className="align-top text-slate-700 hover:bg-slate-50/80">
                            <td className="px-3 py-3 font-semibold text-slate-900">{user.username}</td>
                            <td className="px-3 py-3">{user.name || '—'}</td>
                            <td className="px-3 py-3">{user.level}</td>
                            <td className="px-3 py-3">{user.exportLimit || '—'}</td>
                            <td className="px-3 py-3">{user.exportInterval || '—'}</td>
                            <td className="px-3 py-3">
                              <span
                                className={`inline-flex rounded-full px-2 py-1 text-[9px] font-semibold ${
                                  user.isActive
                                    ? 'bg-emerald-100 text-emerald-700'
                                    : 'bg-slate-100 text-slate-500'
                                }`}
                              >
                                {user.isActive ? 'Active' : 'Inactive'}
                              </span>
                            </td>
                            <td className="max-w-[360px] px-3 py-3">
                              {grantedRooms.length === 0 ? (
                                <span className="text-slate-400">No rooms</span>
                              ) : (
                                <p className="leading-relaxed">
                                  {getUniqueRoomIds(grantedRooms).join(', ')}
                                </p>
                              )}
                            </td>
                            {isAdministrator && (
                              <td className="px-3 py-3">
                                <div className="flex justify-end gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => startEdit(user)}
                                    disabled={submitting || deleting}
                                    className="inline-flex items-center gap-1 rounded-md border border-sky-200 px-2 py-1.5 font-semibold text-sky-700 transition hover:bg-sky-50 disabled:opacity-50"
                                  >
                                    <Pencil className="h-3 w-3" />
                                    Edit
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => requestDelete(user)}
                                    disabled={isCurrentUser || !currentUsername || submitting || deleting}
                                    title={
                                      isCurrentUser
                                        ? 'You cannot delete the currently logged-in account.'
                                        : !currentUsername
                                          ? 'Current login username is unavailable.'
                                          : 'Delete user'
                                    }
                                    className="inline-flex items-center gap-1 rounded-md border border-red-200 px-2 py-1.5 font-semibold text-red-700 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                    Delete
                                  </button>
                                </div>
                              </td>
                            )}
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        )}
      </Modal>

      {deleteTarget && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/70 p-4">
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-user-title"
            className="w-full max-w-sm rounded-xl border border-scada-border bg-scada-sidebar p-4 shadow-2xl"
          >
            <div className="flex items-start gap-3">
              <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-red-500/10 text-red-400">
                <Trash2 className="h-4 w-4" />
              </div>
              <div>
                <h2 id="delete-user-title" className="text-sm font-semibold text-slate-100">
                  Delete user?
                </h2>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                  This permanently deletes <strong className="text-slate-200">{deleteTarget.username}</strong>.
                </p>
              </div>
            </div>
            {deleteError && (
              <p role="alert" className="mt-3 rounded-md border border-red-500/20 bg-red-500/10 px-2.5 py-2 text-[10px] text-red-200">
                {deleteError}
              </p>
            )}
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
                className="inline-flex items-center gap-1 rounded-lg border border-scada-border px-3 py-1.5 text-[10px] font-medium text-slate-300 hover:bg-scada-card disabled:opacity-50"
              >
                <X className="h-3 w-3" />
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                disabled={deleting}
                className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-3 py-1.5 text-[10px] font-semibold text-white hover:bg-red-500 disabled:cursor-wait disabled:opacity-50"
              >
                <Trash2 className="h-3 w-3" />
                {deleting ? 'Deleting…' : 'Delete user'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
