import { useState } from 'react'
import { X } from 'lucide-react'
import { DropdownSelect } from '../../components/ui/DropdownSelect'
import { getAssignableRoleEntries } from '../../utils/roles'

const GOOGLE_ONLY_ROLES = new Set(['student', 'instructor'])
const GOOGLE_EMAIL_DOMAIN = '@slu.edu.ph'

export function AddUserModal({ error, saving, onClose, onSubmit, popupPresence = false, actorRole }) {
  const [form, setForm] = useState({
    full_name: '',
    email: '',
    id_number: '',
    course_year: '',
    role: 'student',
    password: '',
  })
  const requiresPassword = (
    !GOOGLE_ONLY_ROLES.has(form.role)
    && form.email.trim()
    && !form.email.trim().toLowerCase().endsWith(GOOGLE_EMAIL_DOMAIN)
  )
  const requiresCourseYear = form.role === 'student'

  const change = (event) => {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }))
  }

  const submit = (event) => {
    event.preventDefault()
    onSubmit({
      full_name: form.full_name.trim(),
      email: form.email.trim().toLowerCase(),
      id_number: form.id_number.trim() || null,
      course_year: form.course_year.trim() || null,
      role: form.role,
      ...(form.password ? { password: form.password } : {}),
    })
  }

  const inputClass =
    'mt-1 w-full rounded-lg border border-palm-leaf/40 bg-white px-3 py-2 text-sm text-evergreen'
  const labelClass = 'block text-sm font-medium text-evergreen'

  return (
    <div
      data-popup-presence={popupPresence ? 'exiting' : undefined}
      aria-hidden={popupPresence || undefined}
      className="fixed inset-0 z-[100] flex items-center justify-center bg-evergreen/50 p-4"
    >
      <form
        onSubmit={submit}
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-user-title"
        className="w-full max-w-lg rounded-2xl border border-palm-leaf/30 bg-white p-5 shadow-2xl md:p-6"
      >
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <h2 id="add-user-title" className="text-lg font-bold text-evergreen">
              Add user
            </h2>
            <p className="mt-1 text-sm text-hunter-green">
              Create an active account and assign its role.
            </p>
          </div>
          <button
            type="button"
            aria-label="Close"
            disabled={saving}
            onClick={onClose}
            className="rounded-lg p-2 text-hunter-green hover:bg-palm-leaf/10 disabled:opacity-50"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-4">
          {error && (
            <p role="alert" className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800">
              {error}
            </p>
          )}
          <label className={labelClass}>
            Role
            <DropdownSelect
              value={form.role}
              onValueChange={(role) => setForm((current) => ({ ...current, role }))}
              aria-label="User role"
              menuMinWidth={220}
              className={inputClass}
            >
              {getAssignableRoleEntries(actorRole).map(([role, label]) => (
                <option key={role} value={role}>{label}</option>
              ))}
            </DropdownSelect>
          </label>
          <label className={labelClass}>
            Full name
            <input
              name="full_name"
              value={form.full_name}
              onChange={change}
              maxLength={255}
              required
              className={inputClass}
            />
          </label>
          <label className={labelClass}>
            Email
            <input
              name="email"
              type="email"
              value={form.email}
              onChange={change}
              maxLength={255}
              required
              className={inputClass}
            />
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className={labelClass}>
              ID number <span className="font-normal text-hunter-green">(optional)</span>
              <input
                name="id_number"
                value={form.id_number}
                onChange={change}
                maxLength={30}
                className={inputClass}
              />
            </label>
            <label className={labelClass}>
              Course &amp; year{' '}
              <span className={`font-normal ${requiresCourseYear ? 'text-red-700' : 'text-hunter-green'}`}>
                ({requiresCourseYear ? 'required' : 'optional'})
              </span>
              <input
                name="course_year"
                value={form.course_year}
                onChange={change}
                maxLength={100}
                required={requiresCourseYear}
                className={inputClass}
              />
            </label>
          </div>
          {requiresPassword && (
            <label className={labelClass}>
              Temporary password
              <input
                name="password"
                type="password"
                value={form.password}
                onChange={change}
                autoComplete="new-password"
                required
                className={inputClass}
              />
              <span className="mt-1 block text-xs font-normal text-hunter-green">
                Required for staff accounts that do not use an @slu.edu.ph email.
              </span>
            </label>
          )}
        </div>

        <div className="mt-6 flex justify-end gap-2">
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="rounded-lg border border-palm-leaf/50 px-4 py-2 text-sm font-semibold text-hunter-green hover:bg-evergreen/5 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-hunter-green px-4 py-2 text-sm font-semibold text-cornsilk hover:bg-evergreen disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving ? 'Adding…' : 'Add user'}
          </button>
        </div>
      </form>
    </div>
  )
}
