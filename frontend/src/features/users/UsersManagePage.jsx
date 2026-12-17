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
import { ToastFeedback } from '../../components/ui/ToastFeedback'
import { toast } from '../../components/ui/toast'
import { PopupPresence } from '../../components/ui/PopupPresence'
import { StatusSelect } from '../../components/ui/StatusSelect'
import { InstructorAvatar } from '../instructors/InstructorAvatar'
import { useAuth } from '../../hooks/useAuth'
import { useTranslation } from '../../utils/i18n'
import { getAssignableRoleEntries, hasAdminAccess, ROLE_LABELS, ROLES } from '../../utils/roles'
import { AddUserModal } from './AddUserModal'

const ROLE_FILTERS = [
  { role: ROLES.SUPER_ADMIN, label: ROLE_LABELS[ROLES.SUPER_ADMIN], icon: Shield },
  { role: ROLES.ADMINISTRATOR, label: ROLE_LABELS[ROLES.ADMINISTRATOR], icon: UserRound },
  { role: ROLES.TRIL_ADMIN, label: ROLE_LABELS[ROLES.TRIL_ADMIN], icon: ClipboardCheck },
  { role: ROLES.DEPT_HEAD, label: ROLE_LABELS[ROLES.DEPT_HEAD], icon: Building2 },
  { role: ROLES.CUSTODIAN, label: ROLE_LABELS[ROLES.CUSTODIAN], icon: Wrench },
  { role: ROLES.INSTRUCTOR, label: ROLE_LABELS[ROLES.INSTRUCTOR], icon: UserRound },
  { role: ROLES.STUDENT, label: ROLE_LABELS[ROLES.STUDENT], icon: GraduationCap },
]
const ROLE_DEPARTMENTS = {
  [ROLES.SUPER_ADMIN]: 'ISTSD',
  [ROLES.ADMINISTRATOR]: 'ISTSD',
  [ROLES.TRIL_ADMIN]: 'CIS (TRIL)',
  [ROLES.DEPT_HEAD]: 'CIS',
  [ROLES.CUSTODIAN]: 'ISTSD',
  [ROLES.INSTRUCTOR]: 'CIS',
  [ROLES.STUDENT]: 'CIS',
}
const DEPARTMENT_OPTIONS = ['CIS', 'CIS (TRIL)', 'ISTSD']
const USER_STATUS_DOT_CLASSES = {
  active: 'bg-fern',
  inactive: 'bg-gray-500',
}

function getUserDepartment(account) {
  return ROLE_DEPARTMENTS[account.role] || account.department?.trim() || ''
}

function getRequestFailureMessage(reason) {
  const detail = reason?.response?.data?.detail
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail)) {
    const messages = detail.map((issue) => issue?.msg).filter(Boolean)
    if (messages.length) return messages.join('; ')
  }
  return 'Request failed.'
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
  const [selectedUsersById, setSelectedUsersById] = useState(new Map())
  const [pendingBulkChange, setPendingBulkChange] = useState(null)
  const [confirmBulkPasswordReset, setConfirmBulkPasswordReset] = useState(false)
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false)
  const [bulkProcessing, setBulkProcessing] = useState(false)
  const [actionNotice, setActionNotice] = useState('')
  const requestVersion = useRef(0)
  const moreFiltersRef = useRef(null)
  const selectVisibleCheckboxRef = useRef(null)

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
    if (!selectedUsersById.size || !users.length) return
    setSelectedUsersById((current) => {
      let changed = false
      const next = new Map(current)
      for (const account of users) {
        if (next.has(account.id) && next.get(account.id) !== account) {
          next.set(account.id, account)
          changed = true
        }
      }
      return changed ? next : current
    })
  }, [users, selectedUsersById.size])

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
    const department = getUserDepartment(account)
    if (departmentFilter === '__unassigned__' && department) return false
    if (departmentFilter && departmentFilter !== '__unassigned__'
      && department !== departmentFilter) return false
    if (courseYearFilter === '__unassigned__' && account.course_year?.trim()) return false
    if (courseYearFilter && courseYearFilter !== '__unassigned__'
      && account.course_year?.trim() !== courseYearFilter) return false
    return true
  }), [users, roleFilter, statusFilter, departmentFilter, courseYearFilter])
  const selectableVisibleUsers = visibleUsers.filter(
    (account) => account.role !== ROLES.SUPER_ADMIN,
  )
  const activeMoreFilterCount = [departmentFilter, courseYearFilter].filter(Boolean).length
  const selectedAccounts = [...selectedUsersById.values()]
  const hasSelectedUsers = selectedAccounts.length > 0
  const selectedVisibleCount = selectableVisibleUsers.filter(
    (account) => selectedUsersById.has(account.id),
  ).length
  const allVisibleSelected = selectableVisibleUsers.length > 0
    && selectedVisibleCount === selectableVisibleUsers.length
  const hiddenSelectionCount = selectedAccounts.length - selectedVisibleCount
  const generatedPasswords = resetPasswordResult?.accounts
    || (resetPasswordResult ? [resetPasswordResult] : [])
  const isBulkResetResult = Array.isArray(resetPasswordResult?.accounts)
  const bulkPasswordResetTargets = selectedAccounts.filter((account) => (
    account.id !== user?.id
    && (account.has_local_password || account.role === ROLES.STUDENT)
  ))
  const bulkDeleteTargets = user?.role === ROLES.SUPER_ADMIN
    ? selectedAccounts.filter((account) => (
      account.id !== user.id && account.role !== ROLES.SUPER_ADMIN
    ))
    : []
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
  const hideUserActions = [ROLES.DEPT_HEAD, ROLES.TRIL_ADMIN].includes(user?.role)

  useEffect(() => {
    if (!selectVisibleCheckboxRef.current) return
    selectVisibleCheckboxRef.current.indeterminate = selectedVisibleCount > 0 && !allVisibleSelected
  }, [allVisibleSelected, selectedVisibleCount])

  function toggleAccountSelection(account) {
    setActionNotice('')
    setSelectedUsersById((current) => {
      const next = new Map(current)
      if (next.has(account.id)) next.delete(account.id)
      else next.set(account.id, account)
      return next
    })
  }

  function toggleVisibleSelection() {
    setActionNotice('')
    setSelectedUsersById((current) => {
      const next = new Map(current)
      if (allVisibleSelected) {
        selectableVisibleUsers.forEach((account) => next.delete(account.id))
      } else {
        selectableVisibleUsers.forEach((account) => next.set(account.id, account))
      }
      return next
    })
  }

  function queueBulkChange(type, value) {
    const accounts = selectedAccounts.filter((account) => (
      account.id !== user?.id
      && account.role !== ROLES.SUPER_ADMIN
      && !(type === 'status' && account.role === ROLES.ADMINISTRATOR)
    ))
    if (!accounts.length) {
      setActionNotice('No eligible selected accounts to change. Your own account and protected administrator accounts are excluded.')
      return
    }
    setActionNotice('')
    setPendingBulkChange({
      type,
      value,
      accounts,
      skippedCount: selectedAccounts.length - accounts.length,
    })
  }

  async function updateRole(account, role) {
    try {
      await api.patch(`/users/${account.id}`, { role })
      await loadUsers(search)
      toast.success('User role updated.')
    } catch (err) {
      setError(err.response?.data?.detail || 'Unable to update role.')
    }
  }

  async function updateAccountStatus(account, value) {
    try {
      await api.patch(`/users/${account.id}`, { is_active: value === 'active' })
      await loadUsers(search)
      toast.success(`User account ${value === 'active' ? 'activated' : 'deactivated'}.`)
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

  async function applyBulkChange() {
    if (!pendingBulkChange) return

    const change = pendingBulkChange
    const targets = change.accounts.filter((account) => (
      change.type === 'role'
        ? account.role !== change.value
        : account.is_active !== (change.value === 'active')
    ))
    if (!targets.length) {
      setPendingBulkChange(null)
      setActionNotice('All eligible selected users already have that value.')
      return
    }
    const payload = change.type === 'role'
      ? { role: change.value }
      : { is_active: change.value === 'active' }
    setBulkProcessing(true)
    setError('')
    setActionNotice('')
    const results = await Promise.allSettled(
      targets.map(async (account) => api.patch(`/users/${account.id}`, payload)),
    )
    const failures = results.flatMap((result, index) => (
      result.status === 'rejected'
        ? [{ account: targets[index], reason: result.reason }]
        : []
    ))
    setSelectedUsersById(new Map(failures.map(({ account }) => [account.id, account])))
    setPendingBulkChange(null)
    await loadUsers(search)
    const succeededCount = results.length - failures.length
    const unchangedCount = change.accounts.length - targets.length
    const resultMessage = failures.length
      ? `${succeededCount} of ${targets.length} eligible users updated${
        unchangedCount ? `; ${unchangedCount} already had that value` : ''
      }${change.skippedCount ? `; ${change.skippedCount} protected account(s) skipped` : ''}. Failed: ${
        failures.map(({ account, reason }) => (
          `${account.full_name} (${getRequestFailureMessage(reason)})`
        )).join('; ')
      }.`
      : `Updated ${succeededCount} selected users${
          unchangedCount ? `; ${unchangedCount} already had that value` : ''
        }${change.skippedCount ? `; ${change.skippedCount} protected account(s) skipped` : ''}.`
    if (failures.length) setError(resultMessage)
    else setActionNotice(resultMessage)
    setBulkProcessing(false)
  }

  async function resetSelectedPasswords() {
    const targets = bulkPasswordResetTargets
    if (!targets.length) return

    setBulkProcessing(true)
    setError('')
    setActionNotice('')
    const results = await Promise.allSettled(
      targets.map(async (account) => {
        const { data } = await api.post(`/users/${account.id}/reset-password`)
        return {
          id: account.id,
          fullName: account.full_name,
          temporaryPassword: data.temporary_password,
        }
      }),
    )
    const accounts = results.flatMap((result) => (
      result.status === 'fulfilled' ? [result.value] : []
    ))
    const failures = results.flatMap((result, index) => (
      result.status === 'rejected'
        ? [{
          account: targets[index],
          message: getRequestFailureMessage(result.reason),
        }]
        : []
    ))
    const skippedCount = selectedAccounts.length - targets.length
    const skippedAccounts = selectedAccounts.filter((account) => !targets.includes(account))
    setSelectedUsersById(new Map([
      ...skippedAccounts.map((account) => [account.id, account]),
      ...failures.map(({ account }) => [account.id, account]),
    ]))
    setConfirmBulkPasswordReset(false)
    await loadUsers(search)
    setResetPasswordResult({ accounts, failures, skippedCount })
    if (failures.length) {
      toast.error(`Password reset completed with ${failures.length} failure${failures.length === 1 ? '' : 's'}.`)
    } else {
      toast.success(`Temporary passwords generated for ${accounts.length} selected users.`)
    }
    setBulkProcessing(false)
  }

  async function deleteSelectedAccounts() {
    const targets = bulkDeleteTargets
    if (!targets.length) return

    setBulkProcessing(true)
    setError('')
    setActionNotice('')
    const results = await Promise.allSettled(
      targets.map(async (account) => api.delete(`/users/${account.id}`)),
    )
    const failures = results.flatMap((result, index) => (
      result.status === 'rejected'
        ? [{ account: targets[index], reason: result.reason }]
        : []
    ))
    const skippedCount = selectedAccounts.length - targets.length
    const skippedAccounts = selectedAccounts.filter((account) => !targets.includes(account))
    setSelectedUsersById(new Map([
      ...skippedAccounts.map((account) => [account.id, account]),
      ...failures.map(({ account }) => [account.id, account]),
    ]))
    setConfirmBulkDelete(false)
    await loadUsers(search)
    const succeededCount = results.length - failures.length
    const resultMessage = `${succeededCount} of ${targets.length} eligible accounts deleted${
        skippedCount ? `; ${skippedCount} protected account(s) skipped` : ''
      }${
        failures.length
          ? `; failed: ${failures.map(({ account, reason }) => (
            `${account.full_name} (${getRequestFailureMessage(reason)})`
          )).join('; ')}`
          : ''
      }.`
    if (failures.length) setError(resultMessage)
    else setActionNotice(resultMessage)
    setBulkProcessing(false)
  }

  async function createUser(payload) {
    setSavingUser(true)
    setCreateUserError('')
    try {
      await api.post('/users', payload)
      setAddingUser(false)
      await loadUsers(search)
      toast.success('User account created.')
    } catch (err) {
      const detail = err.response?.data?.detail
      const message = Array.isArray(detail)
        ? detail.map((issue) => issue?.msg).filter(Boolean).join('; ')
        : detail
      const errorMessage = message || 'Unable to create user.'
      setCreateUserError(errorMessage)
      toast.error(errorMessage)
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
      toast.success(`Temporary password generated for ${account.full_name}.`)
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
      setSelectedUsersById((current) => {
        const next = new Map(current)
        next.delete(account.id)
        return next
      })
      setUsers((current) => current.filter((listedAccount) => listedAccount.id !== account.id))
      await loadUsers(search)
      toast.success(`${account.full_name} deleted.`)
    } catch (err) {
      setError(err.response?.data?.detail || 'Unable to delete account.')
      setConfirmDeleteAccount(null)
    } finally {
      setDeletingUserId(null)
    }
  }

  const inputClass =
    'rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-normal text-evergreen'

  return (
    <section className="flex h-full min-h-0 flex-col gap-4 overflow-hidden">
      <ToastFeedback
        error={error ? t(error) : ''}
        success={actionNotice ? t(actionNotice) : ''}
      />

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

            {user?.role !== ROLES.DEPT_HEAD && (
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
            )}
          </div>
          <PopupPresence show={selectedAccounts.length > 0} duration={180}>
            {selectedAccounts.length > 0 ? (
              <div
                role="toolbar"
                aria-label={t('Bulk user actions')}
                className="mt-3 flex flex-wrap items-center gap-2 rounded-lg bg-lime-cream/50 p-2"
              >
              <span className="mr-1 pl-1 text-sm font-semibold text-evergreen">
                {selectedAccounts.length} {t('selected')}
                {hiddenSelectionCount > 0
                  ? ` (${hiddenSelectionCount} ${t('hidden by filters')})`
                  : ''}
              </span>
              <DropdownSelect
                value=""
                onValueChange={(role) => queueBulkChange('role', role)}
                disabled={bulkProcessing || user?.role === ROLES.ADMINISTRATOR}
                aria-label={t('Change role for selected users')}
                wrapperClassName="w-48 shrink-0"
                className="w-full"
              >
                <option value="">{t('Role')}</option>
                {getAssignableRoleEntries(user?.role).map(([role, label]) => (
                  <option key={role} value={role}>
                    {t(label)}
                  </option>
                ))}
              </DropdownSelect>
              <StatusSelect
                value=""
                onValueChange={(value) => queueBulkChange('status', value)}
                options={[
                  { value: '', label: t('Status') },
                  { value: 'active', label: t('Active') },
                  { value: 'inactive', label: t('Inactive') },
                ]}
                statusDotClasses={USER_STATUS_DOT_CLASSES}
                disabled={bulkProcessing}
                ariaLabel={t('Change status for selected users')}
                wrapperClassName="w-40 shrink-0"
                className="w-full"
              />
              {hasAdminAccess(user) && (
                <>
                  <button
                    type="button"
                    disabled={bulkProcessing || bulkPasswordResetTargets.length === 0}
                    onClick={() => setConfirmBulkPasswordReset(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-palm-leaf/50 bg-white px-3 py-2 text-sm font-semibold text-evergreen hover:bg-evergreen/5 disabled:opacity-50"
                  >
                    <KeyRound className="h-4 w-4" aria-hidden="true" />
                    {t('Reset passwords')} ({bulkPasswordResetTargets.length})
                  </button>
                  {user?.role === ROLES.SUPER_ADMIN && (
                    <button
                      type="button"
                      disabled={bulkProcessing || bulkDeleteTargets.length === 0}
                      onClick={() => setConfirmBulkDelete(true)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 bg-white px-3 py-2 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                      {t('Delete selected')} ({bulkDeleteTargets.length})
                    </button>
                  )}
                </>
              )}
              <button
                type="button"
                disabled={bulkProcessing}
                onClick={() => setSelectedUsersById(new Map())}
                className="ml-auto rounded-lg px-3 py-2 text-sm font-semibold text-hunter-green hover:bg-white disabled:opacity-50"
              >
                {t('Clear selection')}
              </button>
              </div>
            ) : null}
          </PopupPresence>
        </div>

        <div className="min-h-0 flex-1 overflow-x-auto overflow-y-hidden" role="region" aria-label="User accounts list">
          <div className="flex h-full min-w-[1550px] flex-col">
            <table className="w-full table-fixed text-left text-sm">
              <colgroup>
                {hideUserActions ? (
                  <>
                    <col className="w-[17%]" />
                    <col className="w-[14%]" />
                    <col className="w-[18%]" />
                    <col className="w-[9%]" />
                    <col className="w-[13%]" />
                    <col className="w-[14%]" />
                    <col className="w-[15%]" />
                  </>
                ) : (
                  <>
                    <col className="w-[16%]" />
                    <col className="w-[13%]" />
                    <col className="w-[17%]" />
                    <col className="w-[8%]" />
                    <col className="w-[12%]" />
                    <col className="w-[9%]" />
                    <col className="w-[11%]" />
                    <col className="w-[14%]" />
                  </>
                )}
              </colgroup>
              <thead className="border-b border-palm-leaf/20 bg-gray-100 text-evergreen shadow-sm">
                <tr>
                  <th className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <input
                        ref={selectVisibleCheckboxRef}
                        type="checkbox"
                        checked={allVisibleSelected}
                        disabled={loading || selectableVisibleUsers.length === 0 || bulkProcessing}
                        aria-label={t('Select all selectable users')}
                        onChange={toggleVisibleSelection}
                        className="h-4 w-4 accent-hunter-green"
                      />
                      {t('Name')}
                    </div>
                  </th>
                  <th className="px-4 py-3">{t('Email / ID')}</th>
                  <th className="px-4 py-3">{t('Role')}</th>
                  <th className="px-4 py-3 text-center">{t('Department')}</th>
                  <th className="px-4 py-3 text-center">{t('Status')}</th>
                  <th className="px-4 py-3">{t('Joined Date')}</th>
                  <th className="px-4 py-3">{t('Last Active')}</th>
                  {!hideUserActions && <th className="px-4 py-3">{t('Action')}</th>}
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
                  {hideUserActions ? (
                    <>
                      <col className="w-[17%]" />
                      <col className="w-[14%]" />
                      <col className="w-[18%]" />
                      <col className="w-[9%]" />
                      <col className="w-[13%]" />
                      <col className="w-[14%]" />
                      <col className="w-[15%]" />
                    </>
                  ) : (
                    <>
                      <col className="w-[16%]" />
                      <col className="w-[13%]" />
                      <col className="w-[17%]" />
                      <col className="w-[8%]" />
                      <col className="w-[12%]" />
                      <col className="w-[9%]" />
                      <col className="w-[11%]" />
                      <col className="w-[14%]" />
                    </>
                  )}
                </colgroup>
                <tbody key={roleFilter || 'all-users'}>
                  {loading ? (
                    <tr className="user-filter-row-enter"><td colSpan={hideUserActions ? 7 : 8} className="px-4 py-8 text-center text-hunter-green">{t('Loading users...')}</td></tr>
                  ) : visibleUsers.length === 0 ? (
                    <tr className="user-filter-row-enter"><td colSpan={hideUserActions ? 7 : 8} className="px-4 py-8 text-center text-hunter-green">{t('No users match these filters.')}</td></tr>
                  ) : visibleUsers.map((account) => (
                    <tr
                      key={account.id}
                      tabIndex={0}
                      aria-label={`${t('View profile for')} ${account.full_name}`}
                      onClick={(event) => {
                        const clickedControl = event.target instanceof Element
                          && event.target.closest(
                            'button, input, select, textarea, a, [role="combobox"], [role="option"], [role="listbox"], [role="menuitem"], [contenteditable="true"]',
                          )
                        if (!clickedControl) setSelectedProfile(account)
                      }}
                      onKeyDown={(event) => {
                        if (
                          event.target === event.currentTarget &&
                          (event.key === 'Enter' || event.key === ' ')
                        ) {
                          event.preventDefault()
                          setSelectedProfile(account)
                        }
                      }}
                      className="user-filter-row-enter cursor-pointer border-t border-palm-leaf/20 transition-colors hover:bg-gray-100 focus-visible:bg-gray-100"
                    >
                      <td className="px-4 py-3">
                        <div className="flex min-w-0 items-center gap-2">
                          <input
                            type="checkbox"
                            checked={selectedUsersById.has(account.id)}
                            disabled={bulkProcessing || account.role === ROLES.SUPER_ADMIN}
                            aria-label={account.role === ROLES.SUPER_ADMIN
                              ? `${t('Super Administrator account cannot be selected')}: ${account.full_name}`
                              : `${t('Select user')} ${account.full_name}`}
                            onChange={() => toggleAccountSelection(account)}
                            className="h-4 w-4 shrink-0 accent-hunter-green"
                          />
                          <button
                            type="button"
                            aria-label={`${t('View profile for')} ${account.full_name}`}
                            onClick={() => setSelectedProfile(account)}
                            className="flex min-w-0 cursor-pointer items-center gap-2 text-left hover:text-hunter-green focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hunter-green"
                          >
                            <InstructorAvatar
                              name={account.full_name}
                              photoUrl={account.profile_photo_url}
                              className="h-9 w-9 text-xs"
                            />
                            <span className="min-w-0 break-words font-semibold">{account.full_name}</span>
                          </button>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        {account.id_number || account.email}
                        <div className="text-xs text-hunter-green">{account.email}</div>
                      </td>
                      <td className="px-4 py-3">
                        <DropdownSelect
                          value={account.role}
                          disabled={
                            user?.role === ROLES.ADMINISTRATOR
                            || account.role === ROLES.SUPER_ADMIN
                            || (
                              account.role === ROLES.ADMINISTRATOR
                              && user?.role !== ROLES.SUPER_ADMIN
                            )
                          }
                          onValueChange={(role) => {
                            if (role !== account.role) {
                              setPendingUserChange({ type: 'role', account, value: role })
                            }
                          }}
                          aria-label={`Role for ${account.full_name}`}
                          fullWidth={false}
                          menuMinWidth={220}
                          className="w-[220px] text-sm"
                        >
                          {getAssignableRoleEntries(user?.role).map(([role, label]) => (
                            <option key={role} value={role}>
                              {t(label)}
                            </option>
                          ))}
                        </DropdownSelect>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-center text-xs text-hunter-green">
                        {getUserDepartment(account) || t('Not assigned')}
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
                          disabled={[
                            ROLES.SUPER_ADMIN,
                            ROLES.ADMINISTRATOR,
                          ].includes(account.role)}
                          ariaLabel={`Status for ${account.full_name}`}
                          className="w-full min-w-[148px] rounded-lg border border-palm-leaf/40 bg-white px-2 py-1 text-xs font-normal text-evergreen"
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
                      {!hideUserActions && (
                        <td className="px-4 py-3">
                          <div className="flex flex-nowrap gap-1 whitespace-nowrap">
                            {hasAdminAccess(user)
                              && (account.has_local_password || account.role === ROLES.STUDENT) && (
                              <button
                                type="button"
                                onClick={() => setConfirmPasswordResetAccount(account)}
                                disabled={
                                  hasSelectedUsers
                                  || account.id === user.id
                                  || resettingUserId === account.id
                                }
                                title={account.id === user.id ? t('Cannot reset your own password here.') : undefined}
                                className="inline-flex items-center gap-1 rounded-lg border border-palm-leaf/50 px-1.5 py-1 text-[11px] font-semibold hover:bg-evergreen/5 disabled:opacity-50"
                              >
                                <KeyRound className="h-3 w-3" aria-hidden="true" />
                                {t(resettingUserId === account.id ? 'Resetting...' : 'Reset password')}
                              </button>
                            )}
                            {user?.role === ROLES.SUPER_ADMIN
                              && account.role !== ROLES.SUPER_ADMIN
                              && account.id !== user.id && (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteAccount(account)}
                                  disabled={hasSelectedUsers || deletingUserId === account.id}
                                  className="inline-flex items-center gap-1 rounded-lg border border-red-300 px-1.5 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                                >
                                  <Trash2 className="h-3 w-3" aria-hidden="true" />
                                  {t('Delete')}
                                </button>
                            )}
                          </div>
                        </td>
                      )}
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
            actorRole={user?.role}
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
      <PopupPresence show={Boolean(pendingBulkChange)}>
        {pendingBulkChange && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-evergreen/50 p-4">
            <section
              role="dialog"
              aria-modal="true"
              aria-labelledby="confirm-bulk-user-change-title"
              className="w-full max-w-md rounded-2xl border border-palm-leaf/30 bg-white p-5 shadow-2xl md:p-6"
            >
              <h2 id="confirm-bulk-user-change-title" className="text-lg font-bold text-evergreen">
                {t('Confirm bulk user change')}
              </h2>
              <p className="mt-2 text-sm text-hunter-green">
                {pendingBulkChange.type === 'role'
                  ? t('Change the role for')
                  : t('Change the status for')}
                {' '}{pendingBulkChange.accounts.length}{' '}
                {t('selected users to')}{' '}
                {pendingBulkChange.type === 'role'
                  ? t(ROLE_LABELS[pendingBulkChange.value] || pendingBulkChange.value)
                  : t(pendingBulkChange.value === 'active' ? 'Active' : 'Inactive')}
                ?
              </p>
                {pendingBulkChange.skippedCount > 0 && (
                  <p className="mt-2 text-xs text-hunter-green">
                    {pendingBulkChange.skippedCount} {t('protected account(s) will be skipped.')}
                  </p>
                )}
              <div className="mt-6 flex justify-end gap-2">
                <button
                  type="button"
                  disabled={bulkProcessing}
                  onClick={() => setPendingBulkChange(null)}
                  className="rounded-lg border border-palm-leaf/50 px-4 py-2 text-sm font-semibold text-hunter-green hover:bg-evergreen/5 disabled:opacity-50"
                >
                  {t('Cancel')}
                </button>
                <button
                  type="button"
                  disabled={bulkProcessing}
                  onClick={applyBulkChange}
                  className="rounded-lg bg-hunter-green px-4 py-2 text-sm font-semibold text-cornsilk hover:bg-evergreen disabled:opacity-50"
                >
                  {t(bulkProcessing ? 'Applying...' : 'Apply to selected users')}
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
      <PopupPresence show={confirmBulkPasswordReset}>
        {confirmBulkPasswordReset && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-evergreen/50 p-4">
            <section
              role="dialog"
              aria-modal="true"
              aria-labelledby="confirm-bulk-password-reset-title"
              className="w-full max-w-md rounded-2xl border border-palm-leaf/30 bg-white p-5 shadow-2xl md:p-6"
            >
              <h2 id="confirm-bulk-password-reset-title" className="text-lg font-bold text-evergreen">
                {t('Confirm bulk password reset')}
              </h2>
              <p className="mt-2 text-sm text-hunter-green">
                {t('Generate an individual temporary password for')}
                {' '}{bulkPasswordResetTargets.length}{' '}{t('selected users')}?
              </p>
              <p className="mt-2 text-sm text-hunter-green">
                {t('Each password will be shown once and must be changed at next sign-in.')}
                {selectedAccounts.length > bulkPasswordResetTargets.length
                  ? ` ${selectedAccounts.length - bulkPasswordResetTargets.length} ${t('protected or unsupported account(s) will be skipped.')}`
                  : ''}
              </p>
              <div className="mt-6 flex justify-end gap-2">
                <button
                  type="button"
                  disabled={bulkProcessing}
                  onClick={() => setConfirmBulkPasswordReset(false)}
                  className="rounded-lg border border-palm-leaf/50 px-4 py-2 text-sm font-semibold text-hunter-green hover:bg-evergreen/5 disabled:opacity-50"
                >
                  {t('Cancel')}
                </button>
                <button
                  type="button"
                  disabled={bulkProcessing}
                  onClick={resetSelectedPasswords}
                  className="rounded-lg bg-hunter-green px-4 py-2 text-sm font-semibold text-cornsilk hover:bg-evergreen disabled:opacity-50"
                >
                  {t(bulkProcessing ? 'Resetting...' : 'Reset selected passwords')}
                </button>
              </div>
            </section>
          </div>
        )}
      </PopupPresence>
      <PopupPresence show={confirmBulkDelete}>
        {confirmBulkDelete && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-evergreen/50 p-4">
            <section
              role="dialog"
              aria-modal="true"
              aria-labelledby="confirm-bulk-account-deletion-title"
              className="w-full max-w-md rounded-2xl border border-palm-leaf/30 bg-white p-5 shadow-2xl md:p-6"
            >
              <h2 id="confirm-bulk-account-deletion-title" className="text-lg font-bold text-evergreen">
                {t('Confirm bulk account deletion')}
              </h2>
              <p className="mt-2 text-sm text-hunter-green">
                {t('Delete')}
                {' '}{bulkDeleteTargets.length}{' '}{t('selected accounts?')}
              </p>
              <p className="mt-2 text-sm text-hunter-green">
                {t('Account details will be anonymized and linked records retained. This cannot be undone.')}
                {selectedAccounts.length > bulkDeleteTargets.length
                  ? ` ${selectedAccounts.length - bulkDeleteTargets.length} ${t('administrator or current account(s) will be skipped.')}`
                  : ''}
              </p>
              <div className="mt-6 flex justify-end gap-2">
                <button
                  type="button"
                  disabled={bulkProcessing}
                  onClick={() => setConfirmBulkDelete(false)}
                  className="rounded-lg border border-palm-leaf/50 px-4 py-2 text-sm font-semibold text-hunter-green hover:bg-evergreen/5 disabled:opacity-50"
                >
                  {t('Cancel')}
                </button>
                <button
                  type="button"
                  disabled={bulkProcessing}
                  onClick={deleteSelectedAccounts}
                  className="rounded-lg bg-red-700 px-4 py-2 text-sm font-semibold text-white hover:bg-red-800 disabled:opacity-50"
                >
                  {t(bulkProcessing ? 'Deleting...' : 'Delete selected accounts')}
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
              {t(isBulkResetResult ? 'Bulk password reset results' : 'Temporary password generated')}
            </h2>
            {!isBulkResetResult && (
              <p className="mt-2 text-sm text-hunter-green">
                {t('For')} {resetPasswordResult.fullName}
              </p>
            )}
            <div className="mt-4 max-h-64 space-y-3 overflow-y-auto">
              {generatedPasswords.map((account) => (
                <label key={account.id ?? account.fullName} className="block text-xs font-semibold text-evergreen">
                  {generatedPasswords.length > 1 && (
                    <span className="mb-1 block">{account.fullName}</span>
                  )}
                  <input
                    type="text"
                    aria-label={generatedPasswords.length > 1
                      ? `${t('Temporary password for')} ${account.fullName}`
                      : t('Temporary password')}
                    readOnly
                    value={account.temporaryPassword}
                    onFocus={(event) => event.target.select()}
                    className="w-full rounded-lg border border-palm-leaf/50 bg-gray-50 px-3 py-2 font-mono text-sm font-normal text-evergreen"
                  />
                </label>
              ))}
            </div>
            {generatedPasswords.length > 0 ? (
              <p className="mt-3 text-xs text-hunter-green">
                {t('Share this temporary password securely. The user must change it at next sign-in.')}
              </p>
            ) : (
              <p className="mt-3 text-sm text-hunter-green">{t('No passwords were generated.')}</p>
            )}
            {resetPasswordResult.failures?.length > 0 && (
              <div role="alert" className="mt-3 rounded-lg border border-red-300 bg-red-50 p-3 text-xs text-red-800">
                <p className="font-semibold">{t('Could not reset these accounts:')}</p>
                <ul className="mt-1 list-disc pl-5">
                  {resetPasswordResult.failures.map(({ account, message }) => (
                    <li key={account.id}>{account.full_name}: {t(message)}</li>
                  ))}
                </ul>
              </div>
            )}
            {resetPasswordResult.skippedCount > 0 && (
              <p className="mt-2 text-xs text-hunter-green">
                {resetPasswordResult.skippedCount} {t('protected or unsupported account(s) were skipped.')}
              </p>
            )}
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