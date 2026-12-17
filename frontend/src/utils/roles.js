export const ROLES = {
  SUPER_ADMIN: 'super_admin',
  ADMINISTRATOR: 'administrator',
  TRIL_ADMIN: 'tril_admin',
  DEPT_HEAD: 'dept_head',
  CUSTODIAN: 'custodian',
  INSTRUCTOR: 'instructor',
  STUDENT: 'student',
}

export const ADMIN_ROLES = [ROLES.SUPER_ADMIN, ROLES.ADMINISTRATOR]

export const ROLE_LABELS = {
  super_admin: 'Super Administrator',
  administrator: 'Administrator',
  tril_admin: 'TRIL Coordinator',
  dept_head: 'Department Head',
  custodian: 'Lab Custodian',
  instructor: 'Instructor',
  student: 'Student',
}

export function getAssignableRoleEntries(actorRole) {
  return Object.entries(ROLE_LABELS).filter(([role]) => (
    actorRole === ROLES.SUPER_ADMIN
    || ![ROLES.SUPER_ADMIN, ROLES.ADMINISTRATOR].includes(role)
  ))
}

export function hasAdminAccess(user) {
  return ADMIN_ROLES.includes(user?.role)
}

export function getRoleHomePath(user) {
  return user?.role === ROLES.STUDENT ? '/reserve' : '/'
}

export function hasRole(user, allowedRoles) {
  if (!user) return false
  if (allowedRoles.includes(ROLES.SUPER_ADMIN) && hasAdminAccess(user)) return true
  return allowedRoles.includes(user.role)
}