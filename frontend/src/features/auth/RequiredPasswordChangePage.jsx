import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import { toast } from '../../components/ui/toast'
import { useTranslation } from '../../utils/i18n'
import { getRoleHomePath } from '../../utils/roles'

export function RequiredPasswordChangePage() {
  const { user, changePassword } = useAuth()
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const passwordIsValid = newPassword.length >= 10
    && /[A-Z]/.test(newPassword)
    && /[a-z]/.test(newPassword)
    && /\d/.test(newPassword)
  const passwordsMatch = newPassword === confirmPassword

  async function submitPasswordChange(event) {
    event.preventDefault()
    setError('')
    if (!passwordIsValid) {
      setError('Use 10+ characters, uppercase, lowercase, and a number.')
      return
    }
    if (!passwordsMatch) {
      setError('Passwords do not match.')
      return
    }

    setSaving(true)
    try {
      await changePassword({
        current_password: currentPassword,
        new_password: newPassword,
        confirm_password: confirmPassword,
      })
      toast.success('Password changed successfully.')
      navigate(getRoleHomePath(user), { replace: true })
    } catch (requestError) {
      const message = requestError.response?.data?.detail || 'Unable to change password.'
      setError(message)
      toast.error(message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-page-background p-4">
      <form
        onSubmit={submitPasswordChange}
        className="w-full max-w-md rounded-xl border border-palm-leaf/30 bg-white p-6 shadow-lg"
        aria-labelledby="required-password-change-title"
      >
        <h1 id="required-password-change-title" className="text-xl font-bold text-evergreen">
          {t('Change your password')}
        </h1>
        <p className="mt-2 text-sm text-hunter-green">
          {t('An administrator reset your password. Set a new password to continue.')}
        </p>

        {error && (
          <div role="alert" className="mt-4 rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800">
            {t(error)}
          </div>
        )}

        <div className="mt-5 space-y-4">
          <label className="block text-xs font-semibold text-evergreen">
            {t('Temporary password')}
            <input
              type="password"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
              required
              maxLength={128}
              className="mt-1 w-full rounded-lg border border-palm-leaf/50 px-3 py-2 text-sm"
            />
          </label>
          <label className="block text-xs font-semibold text-evergreen">
            {t('New Password')}
            <input
              type="password"
              autoComplete="new-password"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              required
              minLength={10}
              maxLength={128}
              className="mt-1 w-full rounded-lg border border-palm-leaf/50 px-3 py-2 text-sm"
            />
          </label>
          <label className="block text-xs font-semibold text-evergreen">
            {t('Confirm New Password')}
            <input
              type="password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              required
              minLength={10}
              maxLength={128}
              className="mt-1 w-full rounded-lg border border-palm-leaf/50 px-3 py-2 text-sm"
            />
          </label>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="mt-6 w-full rounded-lg bg-hunter-green px-4 py-2.5 text-sm font-semibold text-cornsilk disabled:opacity-50"
        >
          {saving ? t('Saving...') : t('Set new password')}
        </button>
      </form>
    </main>
  )
}
