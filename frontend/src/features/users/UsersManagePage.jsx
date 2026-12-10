import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Building2,
  ClipboardCheck,
  GraduationCap,
  KeyRound,
  Search,
  Shield,
  SlidersHorizontal,
  Trash2,
  UserPlus,
  UserRound,
  Wrench,
  X,
} from 'lucide-react'
import api from '../../api/client'
import { DropdownSelect } from '../../components/ui/DropdownSelect'
import { PopupPresence } from '../../components/ui/PopupPresence'
import { StatusSelect } from '../../components/ui/StatusSelect'
import { InstructorAvatar } from '../instructors/InstructorAvatar'
import { useAuth } from '../../hooks/useAuth'
import { useTranslation } from '../../utils/i18n'
import { ROLE_LABELS, ROLES } from '../../utils/roles'
import { AddUserModal } from './AddUserModal'

const ROLE_FILTERS = [
  { role: ROLES.SUPER_ADMIN, label: ROLE_LABELS[ROLES.SUPER_ADMIN], icon: Shield },
  { role: ROLES.TRIL_ADMIN, label: ROLE_LABELS[ROLES.TRIL_ADMIN], icon: ClipboardCheck },
  { role: ROLES.DEPT_HEAD, label: ROLE_LABELS[ROLES.DEPT_HEAD], icon: Building2 },
  { role: ROLES.CUSTODIAN, label: ROLE_LABELS[ROLES.CUSTODIAN], icon: Wrench },
  { role: ROLES.INSTRUCTOR, label: ROLE_LABELS[ROLES.INSTRUCTOR], icon: UserRound },
  { role: ROLES.STUDENT, label: ROLE_LABELS[ROLES.STUDENT], icon: GraduationCap },
]
const DEPARTMENT_OPTIONS = ['CIS (TRIL)', 'ISTSD']
const USER_STATUS_DOT_CLASSES = {
  active: 'bg-emerald-700',
  inactive: 'bg-gray-500',
}

function formatUserTimestamp(value, includeTime = false) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''

  return new Intl.DateTimeFormat(undefined, {
    year: 'numeric',
    month: includeTime ? 'short' : 'long',
    day: 'numeric',
    ...(includeTime ? { hour: 'numeric', minute: '2-digit' } : {}),
  }).format(date)
}

export function UsersManagePage() {
  const { user } = useAuth()
  const { t } = useTranslation()
  const [users, setUsers] = useState([])
  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [departmentFilter, setDepartmentFilter] = useState('')
  const [courseYearFilter, setCourseYearFilter] = useState('')
  const [showMoreFilters, setShowMoreFilters] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [addingUser, setAddingUser] = useState(false)
  const [savingUser, setSavingUser] = useState(false)
  const [createUserError, setCreateUserError] = useState('')
  const [resettingUserId, setResettingUserId] = useState(null)
  const [confirmPasswordResetAccount, setConfirmPasswordResetAccount] = useState(null)
  const [resetPasswordResult, setResetPasswordResult] = useState(null)
  const [deletingUserId, setDeletingUserId] = useState(null)
  const [confirmDeleteAccount, setConfirmDeleteAccount] = useState(null)
  const [selectedProfile, setSelectedProfile] = useState(null)
  const [pendingUserChange, setPendingUserChange] = useState(null)
  const [confirmingUserChange, setConfirmingUserChange] = useState(false)
  const requestVersion = useRef(0)
  const moreFiltersRef = useRef(null)

  const loadUsers = useCallback(async (searchTerm = '') => {
    const currentRequest = ++requestVersion.current
    setLoading(true)
    try {
      const trimmedSearch = searchTerm.trim()
      const { data } = await api.get('/users', {
        params: trimmedSearch ? { search: trimmedSearch } : undefined,
      })
      if (currentRequest !== requestVersion.current) return
      setUsers(data)
      setError('')
    } catch (err) {
      if (currentRequest === requestVersion.current) {
        setError(err.response?.data?.detail || 'Unable to load users.')
      }
    } finally {
      if (currentRequest === requestVersion.current) setLoading(false)
    }
  }, [])

  useEffect(() => {
    const timeout = window.setTimeout(() => loadUsers(search), 250)
    return () => window.clearTimeout(timeout)
  }, [loadUsers, search])

  useEffect(() => {
    if (!showMoreFilters) return undefined
    const handlePointerDown = (event) => {
      if (!moreFiltersRef.current?.contains(event.target)) setShowMoreFilters(false)
    }
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setShowMoreFilters(false)
    }
    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [showMoreFilters])

  const courseYearOptions = useMemo(
    () => [...new Set(users.map((account) => account.course_year?.trim()).filter(Boolean))]
      .sort((left, right) => left.localeCompare(right)),
    [users],
  )
  const visibleUsers = useMemo(() => users.filter((account) => {
    if (roleFilter && account.role !== roleFilter) return false
    if (statusFilter === 'active' && !account.is_active) return false
    if (statusFilter === 'inactive' && account.is_active) return false
    if (departmentFilter === '__unassigned__' && account.department?.trim()) return false
    if (departmentFilter && departmentFilter !== '__unassigned__'
      && account.department?.trim() !== departmentFilter) return false
    if (courseYearFilter === '__unassigned__' && account.course_year?.trim()) return false
    if (courseYearFilter && courseYearFilter !== '__unassigned__'
      && account.course_year?.trim() !== courseYearFilter) return false
    return true
  }), [users, roleFilter, statusFilter, departmentFilter, courseYearFilter])
  const activeMoreFilterCount = [departmentFilter, courseYearFilter].filter(Boolean).length
  const pendingChangeCurrentValue = pendingUserChange
    ? pendingUserChange.type === 'role'
      ? t(ROLE_LABELS[pendingUserChange.account.role] || pendingUserChange.account.role)
      : t(pendingUserChange.account.is_active ? 'Active' : 'Inactive')
    : ''
  const pendingChangeNewValue = pendingUserChange
    ? pendingUserChange.type === 'role'
      ? t(ROLE_LABELS[pendingUserChange.value] || pendingUserChange.value)
      : t(pendingUserChange.value === 'active' ? 'Active' : 'Inactive')
    : ''
  const userCountLabel = t(
    statusFilter === 'active'
      ? 'Total active users'
      : statusFilter === 'inactive'
        ? 'Total inactive users'
        : 'Total users',
  )
  const displayedUserCount = loading || error ? '—' : visibleUsers.length

  async function updateRole(account, role) {
    try {
      await api.patch(`/users/${account.id}`, { role })
      await loadUsers(search)
    } catch (err) {
      setError(err.response?.data?.detail || 'Unable to update role.')
    }
  }

  async function updateAccountStatus(account, value) {
    try {
      await api.patch(`/users/${account.id}`, { is_active: value === 'active' })
      await loadUsers(search)
    } catch (err) {
      setError(err.response?.data?.detail || 'Unable to update account.')
    }
  }

  async function confirmUserChange() {
    if (!pendingUserChange) return

    setConfirmingUserChange(true)
    try {
      if (pendingUserChange.type === 'role') {
        await updateRole(pendingUserChange.account, pendingUserChange.value)
      } else {
        await updateAccountStatus(pendingUserChange.account, pendingUserChange.value)
      }
    } finally {
      setConfirmingUserChange(false)
      setPendingUserChange(null)
    }
  }

  async function createUser(payload) {
    setSavingUser(true)
    setCreateUserError('')
    try {
      await api.post('/users', payload)
      setAddingUser(false)
      await loadUsers(search)
    } catch (err) {
      const detail = err.response?.data?.detail
      const message = Array.isArray(detail)
        ? detail.map((issue) => issue?.msg).filter(Boolean).join('; ')
        : detail
      setCreateUserError(message || 'Unable to create user.')
    } finally {
      setSavingUser(false)
    }
  }

  async function resetUserPassword(account) {
    setError('')
    setResettingUserId(account.id)
    try {
      const { data } = await api.post(`/users/${account.id}/reset-password`)
      setResetPasswordResult({
        fullName: account.full_name,
        temporaryPassword: data.temporary_password,
      })
      setConfirmPasswordResetAccount(null)
    } catch (err) {
      setError(err.response?.data?.detail || 'Unable to reset password.')
      setConfirmPasswordResetAccount(null)
    } finally {
      setResettingUserId(null)
    }
  }

  async function deleteUserAccount(account) {
    setError('')
    setDeletingUserId(account.id)
    try {
      await api.delete(`/users/${account.id}`)
      setConfirmDeleteAccount(null)
      setUsers((current) => current.filter((listedAccount) => listedAccount.id !== account.id))
      await loadUsers(search)
    } catch (err) {
      setError(err.response?.data?.detail || 'Unable to delete account.')
      setConfirmDeleteAccount(null)
    } finally {
      setDeletingUserId(null)
    }
  }

  const inputClass =
    'rounded-lg border border-palm-leaf/40 bg-white px-3 py-2 text-sm font-normal text-evergreen'

  return (
    <section className="flex h-full min-h-0 flex-col gap-4 overflow-hidden">
      {error && (
        <div role="alert" className="shrink-0 rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800">
          {t(error)}
        </div>
      )}

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-palm-leaf/30 bg-white shadow-sm">
        <div className="shrink-0 border-b border-palm-leaf/20 p-4">
          <div className="flex flex-wrap items-center gap-3">
            <label className="relative min-w-[220px] flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-hunter-green" aria-hidden="true" />
              <input
                type="search"
                value={search}
                maxLength={255}
                onChange={(event) => setSearch(event.target.value)}
                placeholder={t('Search users by name, email, ID, or course...')}
                aria-label={t('Search users')}
                className={`${inputClass} w-full pl-9`}
              />
            </label>

            <div
              role="status"
              aria-label={`${displayedUserCount} ${userCountLabel}`}
              className="inline-flex h-10 shrink-0 items-center gap-2 rounded-lg border border-palm-leaf/20 bg-white px-3 shadow-sm"
            >
              <span className="text-lg font-bold leading-tight text-evergreen">{displayedUserCount}</span>
              <span className="whitespace-nowrap text-xs text-hunter-green">{userCountLabel}</span>
            </div>

            <div role="group" aria-label="Filter users by role" className="flex shrink-0 items-center gap-1.5">
              <span className="mr-1 text-xs font-semibold text-hunter-green">{t('Roles')}</span>
              {ROLE_FILTERS.map(({ role, label, icon: Icon }) => (
                <button
                  key={role}
                  type="button"
                  title={t(label)}
                  aria-label={`${t('Filter by')} ${t(label)}`}
                  aria-pressed={roleFilter === role}
                  onClick={() => setRoleFilter((current) => current === role ? '' : role)}
                  className={`flex h-9 w-9 items-center justify-center rounded-lg border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hunter-green ${
                    roleFilter === role
                      ? 'border-gray-400 bg-gray-200 text-gray-700'
                      : 'border-gray-200 bg-white text-gray-500 hover:bg-gray-50'
                  }`}
                >
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </button>
              ))}
              {roleFilter && (
                <button
                  type="button"
                  title={t('Clear role filter')}
                  aria-label={t('Clear role filter')}
                  onClick={() => setRoleFilter('')}
                  className="ml-1 flex h-8 w-8 items-center justify-center rounded-full border border-gray-300 text-gray-600 hover:bg-gray-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gray-500"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>

            <StatusSelect
              value={statusFilter}
              onValueChange={setStatusFilter}
              options={[
                { value: 'active', label: t('Active') },
                { value: 'inactive', label: t('Inactive') },
              ]}
              statusDotClasses={USER_STATUS_DOT_CLASSES}
              includeAll
              allLabel={t('All')}
              menuAlign="right"
              className={`${inputClass} w-36`}
              ariaLabel={t('Filter users by status')}
            />

            <div ref={moreFiltersRef} className="relative">
              <button
                type="button"
                aria-expanded={showMoreFilters}
                aria-controls="users-more-filters"
                onClick={() => setShowMoreFilters((open) => !open)}
                className={`${inputClass} inline-flex items-center gap-2 whitespace-nowrap hover:bg-gray-50`}
              >
                <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
                {t('More filters')}
                {activeMoreFilterCount > 0 && (
                  <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-hunter-green px-1 text-[10px] font-semibold text-white">
                    {activeMoreFilterCount}
                  </span>
                )}
              </button>
              <PopupPresence show={showMoreFilters} duration={160}>
                {showMoreFilters && (
                  <div
                    id="users-more-filters"
                    role="region"
                    aria-label="Additional user filters"
                    className="absolute right-0 top-full z-30 mt-2 w-[min(32rem,calc(100vw-2rem))] rounded-xl border border-gray-200 bg-white p-4 shadow-xl"
                  >
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <h3 className="text-sm font-bold text-evergreen">{t('More filters')}</h3>
                    {activeMoreFilterCount > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setDepartmentFilter('')
                          setCourseYearFilter('')
                        }}
                        className="rounded px-2 py-1 text-xs font-semibold text-hunter-green hover:bg-lime-cream"
                      >
                        {t('Clear')}
                      </button>
                    )}
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="block text-xs font-semibold text-evergreen">
                      {t('Department')}
                      <DropdownSelect
                        value={departmentFilter}
                        onValueChange={setDepartmentFilter}
                        aria-label={t('Filter users by department')}
                        className={`${inputClass} mt-1 w-full`}
                      >
                        <option value="">{t('All departments')}</option>
                        <option value="__unassigned__">{t('Not assigned')}</option>
                        {DEPARTMENT_OPTIONS.map((department) => (
                          <option key={department} value={department}>{department}</option>
                        ))}
                      </DropdownSelect>
                    </label>
                    <label className="block text-xs font-semibold text-evergreen">
                      {t('Course / year')}
                      <DropdownSelect
                        value={courseYearFilter}
                        onValueChange={setCourseYearFilter}
                        aria-label={t('Filter users by course or year')}
                        className={`${inputClass} mt-1 w-full`}
                      >
                        <option value="">{t('All courses / years')}</option>
                        <option value="__unassigned__">{t('Not assigned')}</option>
                        {courseYearOptions.map((courseYear) => (
                          <option key={courseYear} value={courseYear}>{courseYear}</option>
                        ))}
                      </DropdownSelect>
                    </label>
                  </div>
                  </div>
                )}
              </PopupPresence>
            </div>

            <button
              type="button"
              onClick={() => {
                setError('')
                setCreateUserError('')
                setAddingUser(true)
              }}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-hunter-green px-4 text-sm font-semibold text-cornsilk hover:bg-evergreen"
            >
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              {t('Add Users')}
            </button>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-x-auto overflow-y-hidden" role="region" aria-label="User accounts list">
          <div className="flex h-full min-w-[1450px] flex-col">
            <table className="w-full table-fixed text-left text-sm">
              <colgroup>
                <col className="w-[16%]" />
                <col className="w-[16%]" />
                <col className="w-[14%]" />
                <col className="w-[12%]" />
                <col className="w-[11%]" />
                <col className="w-[13%]" />
                <col className="w-[18%]" />
              </colgroup>
              <thead className="border-b border-palm-leaf/20 bg-gray-100 text-evergreen shadow-sm">
                <tr>
                  <th className="px-4 py-3">{t('Name')}</th>
                  <th className="px-4 py-3">{t('Email / ID')}</th>
                  <th className="px-4 py-3">{t('Role')}</th>
                  <th className="px-4 py-3">{t('Status')}</th>
                  <th className="px-4 py-3">{t('Joined Date')}</th>
                  <th className="px-4 py-3">{t('Last Active')}</th>
                  <th className="px-4 py-3">{t('Action')}</th>
                </tr>
              </thead>
            </table>
            <div
              className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden"
              role="region"
              aria-label="Scrollable user rows"
            >
              <table className="w-full table-fixed text-left text-sm">
                <colgroup>
                  <col className="w-[16%]" />
                  <col className="w-[16%]" />
                  <col className="w-[14%]" />
                  <col className="w-[12%]" />
                  <col className="w-[11%]" />
                  <col className="w-[13%]" />
                  <col className="w-[18%]" />
                </colgroup>
                <tbody key={roleFilter || 'all-users'}>
                  {loading ? (
                    <tr className="user-filter-row-enter"><td colSpan="7" className="px-4 py-8 text-center text-hunter-green">{t('Loading users...')}</td></tr>
                  ) : visibleUsers.length === 0 ? (
                    <tr className="user-filter-row-enter"><td colSpan="7" className="px-4 py-8 text-center text-hunter-green">{t('No users match these filters.')}</td></tr>
                  ) : visibleUsers.map((account) => (
                    <tr key={account.id} className="user-filter-row-enter border-t border-palm-leaf/20">
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          aria-label={`${t('View profile for')} ${account.full_name}`}
                          onClick={() => setSelectedProfile(account)}
                          className="flex min-w-0 items-center gap-2 text-left hover:text-hunter-green focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hunter-green"
                        >
                          <InstructorAvatar
                            name={account.full_name}
                            photoUrl={account.profile_photo_url}
                            className="h-9 w-9 text-xs"
                          />
                          <span className="min-w-0 break-words font-semibold">{account.full_name}</span>
                        </button>
                      </td>
                      <td className="px-4 py-3">
                        {account.id_number || account.email}
                        <div className="text-xs text-hunter-green">{account.email}</div>
                      </td>
                      <td className="px-4 py-3">
                        <DropdownSelect
                          value={account.role}
                          disabled={account.role === 'super_admin' && user?.role !== 'super_admin'}
                          onValueChange={(role) => {
                            if (role !== account.role) {
                              setPendingUserChange({ type: 'role', account, value: role })
                            }
                          }}
                          aria-label={`Role for ${account.full_name}`}
                          fullWidth={false}
                          menuMinWidth={220}
                          className="w-[168px] text-sm"
                        >
                          {Object.entries(ROLE_LABELS).map(([role, label]) => (
                            <option key={role} value={role}>
                              {t(label)}
                            </option>
                          ))}
                        </DropdownSelect>
                      </td>
                      <td className="px-4 py-3">
                        <StatusSelect
                          value={account.is_active ? 'active' : 'inactive'}
                          onValueChange={(value) => {
                            if (value !== (account.is_active ? 'active' : 'inactive')) {
                              setPendingUserChange({ type: 'status', account, value })
                            }
                          }}
                          options={[
                            { value: 'active', label: t('Active') },
                            { value: 'inactive', label: t('Inactive') },
                          ]}
                          statusDotClasses={USER_STATUS_DOT_CLASSES}
                          disabled={account.role === 'super_admin' && account.id !== user?.id}
                          ariaLabel={`Status for ${account.full_name}`}
                          className="w-full rounded-lg border border-palm-leaf/40 bg-white px-2 py-1 text-xs font-normal text-evergreen"
                        />
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-hunter-green">
                        {formatUserTimestamp(account.created_at) || t('Not available')}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-hunter-green">
                        {account.last_login_at
                          ? formatUserTimestamp(account.last_login_at, true)
                          : t('Never')}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-nowrap gap-2 whitespace-nowrap">
                          {user?.role === ROLES.SUPER_ADMIN
                            && (account.has_local_password || account.role === ROLES.STUDENT) && (
                            <button
                              type="button"
                              onClick={() => setConfirmPasswordResetAccount(account)}
                              disabled={account.id === user.id || resettingUserId === account.id}
                              title={account.id === user.id ? t('Cannot reset your own password here.') : undefined}
                              className="inline-flex items-center gap-1 rounded-lg border border-palm-leaf/50 px-3 py-1.5 text-xs font-semibold hover:bg-evergreen/5 disabled:opacity-50"
                            >
                              <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                              {t(resettingUserId === account.id ? 'Resetting...' : 'Reset password')}
                            </button>
                          )}
                          {user?.role === ROLES.SUPER_ADMIN
                            && account.role !== ROLES.SUPER_ADMIN
                            && account.id !== user.id && (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteAccount(account)}
                                disabled={deletingUserId === account.id}
                                className="inline-flex items-center gap-1 rounded-lg border border-red-300 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                {t('Delete')}
                              </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
      <PopupPresence show={addingUser}>
        {addingUser && (
          <AddUserModal
            error={createUserError}
            saving={savingUser}
            onClose={() => {
              setAddingUser(false)
              setCreateUserError('')
            }}
            onSubmit={createUser}
          />
        )}
      </PopupPresence>
      <PopupPresence show={Boolean(pendingUserChange)}>
        {pendingUserChange && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-evergreen/50 p-4">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-user-change-title"
            className="w-full max-w-md rounded-2xl border border-palm-leaf/30 bg-white p-5 shadow-2xl md:p-6"
          >
            <h2 id="confirm-user-change-title" className="text-lg font-bold text-evergreen">
              {t('Confirm user change')}
            </h2>
            <p className="mt-2 text-sm text-hunter-green">
              {t('Confirm this change for')} {pendingUserChange.account.full_name}?
            </p>
            <dl className="mt-4 space-y-2 text-sm">
              <div>
                <dt className="inline font-semibold text-evergreen">
                  {t(pendingUserChange.type === 'role' ? 'Role' : 'Status')}:
                </dt>
                <dd className="ml-1 inline text-hunter-green">
                  {pendingChangeCurrentValue} {t('to')} {pendingChangeNewValue}
                </dd>
              </div>
            </dl>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                disabled={confirmingUserChange}
                onClick={() => setPendingUserChange(null)}
                className="rounded-lg border border-palm-leaf/50 px-4 py-2 text-sm font-semibold text-hunter-green hover:bg-evergreen/5 disabled:opacity-50"
              >
                {t('Cancel')}
              </button>
              <button
                type="button"
                disabled={confirmingUserChange}
                onClick={confirmUserChange}
                className="rounded-lg bg-hunter-green px-4 py-2 text-sm font-semibold text-cornsilk hover:bg-evergreen disabled:opacity-50"
              >
                {t('Confirm')}
              </button>
            </div>
          </section>
          </div>
        )}
      </PopupPresence>
      <PopupPresence show={Boolean(selectedProfile)}>
        {selectedProfile && (
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-evergreen/50 p-4"
            onClick={() => setSelectedProfile(null)}
          >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="selected-user-profile-name"
            className="w-full max-w-lg rounded-2xl border border-palm-leaf/30 bg-white p-5 shadow-2xl md:p-6"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex min-w-0 items-center gap-4">
                <InstructorAvatar
                  name={selectedProfile.full_name}
                  photoUrl={selectedProfile.profile_photo_url}
                  className="h-16 w-16 text-lg"
                />
                <div className="min-w-0">
                  <h2 id="selected-user-profile-name" className="break-words text-base font-bold text-evergreen">
                    {selectedProfile.full_name}
                  </h2>
                  <p className="mt-1 text-sm text-hunter-green">
                    {t(ROLE_LABELS[selectedProfile.role] || selectedProfile.role)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label={t('Close')}
                onClick={() => setSelectedProfile(null)}
                className="rounded-lg p-1 text-hunter-green hover:bg-evergreen/5"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <dl className="mt-5 grid gap-3 border-t border-palm-leaf/20 pt-4 sm:grid-cols-2">
              <div>
                <dt className="text-xs font-semibold text-hunter-green">{t('Email')}</dt>
                <dd className="break-all text-sm text-evergreen">{selectedProfile.email}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold text-hunter-green">{t('ID Number')}</dt>
                <dd className="text-sm text-evergreen">{selectedProfile.id_number || t('Not assigned')}</dd>
              </div>
              {selectedProfile.role === ROLES.STUDENT && (
                <div>
                  <dt className="text-xs font-semibold text-hunter-green">{t('Course / Year')}</dt>
                  <dd className="text-sm text-evergreen">{selectedProfile.course_year || t('Not assigned')}</dd>
                </div>
              )}
              <div>
                <dt className="text-xs font-semibold text-hunter-green">{t('Department')}</dt>
                <dd className="text-sm text-evergreen">{selectedProfile.department || t('Not assigned')}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold text-hunter-green">{t('Office')}</dt>
                <dd className="text-sm text-evergreen">{selectedProfile.office || t('Not assigned')}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold text-hunter-green">{t('Status')}</dt>
                <dd className="text-sm text-evergreen">
                  {t(selectedProfile.is_active ? 'Active' : 'Inactive')}
                </dd>
              </div>
            </dl>
          </section>
          </div>
        )}
      </PopupPresence>
      <PopupPresence show={Boolean(confirmPasswordResetAccount)}>
        {confirmPasswordResetAccount && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-evergreen/50 p-4">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-password-reset-title"
            className="w-full max-w-md rounded-2xl border border-palm-leaf/30 bg-white p-5 shadow-2xl md:p-6"
          >
            <h2 id="confirm-password-reset-title" className="text-lg font-bold text-evergreen">
              {t('Confirm password reset')}
            </h2>
            <p className="mt-2 text-sm text-hunter-green">
              {t('Generate a temporary password for')} {confirmPasswordResetAccount.full_name}?
            </p>
            <p className="mt-2 text-sm text-hunter-green">
              {t(confirmPasswordResetAccount.has_local_password
                ? 'The current password will stop working. The user must change the temporary password at next sign-in.'
                : 'A local password will be added to this student account. Google Sign-In will remain available, and the user must change the temporary password at next sign-in.')}
            </p>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                disabled={resettingUserId !== null}
                onClick={() => setConfirmPasswordResetAccount(null)}
                className="rounded-lg border border-palm-leaf/50 px-4 py-2 text-sm font-semibold text-hunter-green hover:bg-evergreen/5 disabled:opacity-50"
              >
                {t('Cancel')}
              </button>
              <button
                type="button"
                disabled={resettingUserId !== null}
                onClick={() => resetUserPassword(confirmPasswordResetAccount)}
                className="rounded-lg bg-hunter-green px-4 py-2 text-sm font-semibold text-cornsilk hover:bg-evergreen disabled:opacity-50"
              >
                {t(resettingUserId !== null ? 'Resetting...' : 'Reset password')}
              </button>
            </div>
          </section>
          </div>
        )}
      </PopupPresence>
      <PopupPresence show={Boolean(confirmDeleteAccount)}>
        {confirmDeleteAccount && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-evergreen/50 p-4">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-account-deletion-title"
            className="w-full max-w-md rounded-2xl border border-palm-leaf/30 bg-white p-5 shadow-2xl md:p-6"
          >
            <h2 id="confirm-account-deletion-title" className="text-lg font-bold text-evergreen">
              {t('Confirm account deletion')}
            </h2>
            <p className="mt-2 text-sm text-hunter-green">
              {t('Delete the account for')} {confirmDeleteAccount.full_name}?
            </p>
            <p className="mt-2 text-sm text-hunter-green">
              {t('Personal account details will be anonymized and access revoked. Linked records and audit history will be retained. This cannot be undone.')}
            </p>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                disabled={deletingUserId !== null}
                onClick={() => setConfirmDeleteAccount(null)}
                className="rounded-lg border border-palm-leaf/50 px-4 py-2 text-sm font-semibold text-hunter-green hover:bg-evergreen/5 disabled:opacity-50"
              >
                {t('Cancel')}
              </button>
              <button
                type="button"
                disabled={deletingUserId !== null}
                onClick={() => deleteUserAccount(confirmDeleteAccount)}
                className="rounded-lg bg-red-700 px-4 py-2 text-sm font-semibold text-white hover:bg-red-800 disabled:opacity-50"
              >
                {t(deletingUserId !== null ? 'Deleting...' : 'Delete account')}
              </button>
            </div>
          </section>
          </div>
        )}
      </PopupPresence>
      <PopupPresence show={Boolean(resetPasswordResult)}>
        {resetPasswordResult && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="temporary-password-title"
            className="w-full max-w-md rounded-xl border border-palm-leaf/30 bg-white p-6 shadow-xl"
          >
            <h2 id="temporary-password-title" className="text-lg font-bold text-evergreen">
              {t('Temporary password generated')}
            </h2>
            <p className="mt-2 text-sm text-hunter-green">
              {t('For')} {resetPasswordResult.fullName}
            </p>
            <input
              type="text"
              aria-label={t('Temporary password')}
              readOnly
              value={resetPasswordResult.temporaryPassword}
              onFocus={(event) => event.target.select()}
              className="mt-4 w-full rounded-lg border border-palm-leaf/50 bg-gray-50 px-3 py-2 font-mono text-sm text-evergreen"
            />
            <p className="mt-3 text-xs text-hunter-green">
              {t('Share this temporary password securely. The user must change it at next sign-in.')}
            </p>
            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setResetPasswordResult(null)}
                className="rounded-lg bg-hunter-green px-4 py-2 text-sm font-semibold text-cornsilk"
              >
                {t('Done')}
              </button>
            </div>
          </section>
          </div>
        )}
      </PopupPresence>
    </section>
  )
}