import { describe, expect, it } from 'vitest'
import { getAssignableRoleEntries, getRoleHomePath, ROLES } from './roles'

describe('getRoleHomePath', () => {
  it('sends students to the reservation page instead of the dashboard', () => {
    expect(getRoleHomePath({ role: ROLES.STUDENT })).toBe('/reserve')
  })

  it('keeps the dashboard as the default for other roles', () => {
    expect(getRoleHomePath({ role: ROLES.INSTRUCTOR })).toBe('/')
  })
})

describe('getAssignableRoleEntries', () => {
  it('excludes protected administrator roles for TRIL Coordinators', () => {
    const roles = getAssignableRoleEntries(ROLES.TRIL_ADMIN).map(([role]) => role)

    expect(roles).not.toContain(ROLES.SUPER_ADMIN)
    expect(roles).not.toContain(ROLES.ADMINISTRATOR)
  })

  it('includes protected administrator roles for Super Administrators', () => {
    const roles = getAssignableRoleEntries(ROLES.SUPER_ADMIN).map(([role]) => role)

    expect(roles).toContain(ROLES.SUPER_ADMIN)
    expect(roles).toContain(ROLES.ADMINISTRATOR)
  })
})
