import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AppShell } from './components/layout/AppShell'
import { ToastProvider } from './components/ui/ToastProvider'
import { LoginPage } from './features/auth/LoginPage'
import { ProtectedRoute } from './features/auth/ProtectedRoute'
import { RequiredPasswordChangePage } from './features/auth/RequiredPasswordChangePage'
import { DashboardPage } from './features/dashboard/DashboardPage'
import { UsersManagePage } from './features/users/UsersManagePage'
import { ProfilePage } from './features/profile/ProfilePage'
import { ClassSessionsPage } from './features/sessions/ClassSessionsPage'
import { InstructorProfilePage } from './features/instructors/InstructorProfilePage'
import { AssetsListPage } from './features/assets/AssetsListPage'
import { BorrowManagePage } from './features/borrow/BorrowManagePage'
import { MyBorrowsPage } from './features/borrow/MyBorrowsPage'
import { StudentReservePage } from './features/borrow/StudentReservePage'
import { LogsPage } from './features/logs/LogsPage'
import { ROLES } from './utils/roles'

const DASHBOARD_ROLES = Object.values(ROLES).filter((role) => role !== ROLES.STUDENT)

export default function App() {
  return (
    <ToastProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />

          <Route element={<ProtectedRoute allowPasswordChange />}>
            <Route path="/password-change" element={<RequiredPasswordChangePage />} />
          </Route>

          <Route element={<ProtectedRoute />}>
            <Route element={<AppShell />}>
              <Route element={<ProtectedRoute allowedRoles={DASHBOARD_ROLES} />}>
                <Route path="/" element={<DashboardPage />} />
              </Route>
              <Route path="/sessions" element={<ClassSessionsPage />} />
              <Route
                element={
                  <ProtectedRoute
                    allowedRoles={[
                      ROLES.SUPER_ADMIN,
                      ROLES.TRIL_ADMIN,
                      ROLES.DEPT_HEAD,
                      ROLES.CUSTODIAN,
                    ]}
                  />
                }
              >
                <Route path="/assets" element={<AssetsListPage />} />
              </Route>
              <Route
                element={
                  <ProtectedRoute
                    allowedRoles={[
                      ROLES.SUPER_ADMIN,
                      ROLES.TRIL_ADMIN,
                      ROLES.DEPT_HEAD,
                      ROLES.CUSTODIAN,
                    ]}
                  />
                }
              >
                <Route path="/loans" element={<BorrowManagePage />} />
              </Route>
              <Route
                element={
                  <ProtectedRoute
                    allowedRoles={[ROLES.STUDENT, ROLES.INSTRUCTOR]}
                  />
                }
              >
                <Route path="/my-loans" element={<MyBorrowsPage />} />
              </Route>
              <Route
                element={<ProtectedRoute allowedRoles={[ROLES.STUDENT]} />}
              >
                <Route path="/reserve" element={<StudentReservePage />} />
              </Route>
              <Route path="/users" element={<UsersManagePage />} />
              <Route
                element={<ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN]} />}
              >
                <Route path="/logs" element={<LogsPage />} />
              </Route>
              <Route path="/profile" element={<ProfilePage />} />
              <Route path="/instructors/:instructorId" element={<InstructorProfilePage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Route>
        </Routes>
      </BrowserRouter>
    </ToastProvider>
  )
}