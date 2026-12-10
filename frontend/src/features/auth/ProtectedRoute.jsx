import { Navigate, Outlet } from 'react-router-dom'
import { Loader } from '../../components/ui/Loader'
import { useAuth } from '../../hooks/useAuth'
import { getRoleHomePath, hasRole } from '../../utils/roles'

export function ProtectedRoute({ allowedRoles, allowPasswordChange = false }) {
  const { user, loading } = useAuth()

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader label="Checking SLU session..." />
      </div>
    )
  }

  if (!user) {
    return <Navigate to="/login" replace />
  }

  if (user.must_change_password && !allowPasswordChange) {
    return <Navigate to="/password-change" replace />
  }

  if (allowPasswordChange && !user.must_change_password) {
    return <Navigate to={getRoleHomePath(user)} replace />
  }

  if (allowedRoles && !hasRole(user, allowedRoles)) {
    return <Navigate to={getRoleHomePath(user)} replace />
  }

  return <Outlet />
}