import { describe, expect, it } from 'vitest'
import { getRoleHomePath, ROLES } from './roles'

describe('getRoleHomePath', () => {
  it('sends students to the reservation page instead of the dashboard', () => {
    expect(getRoleHomePath({ role: ROLES.STUDENT })).toBe('/reserve')
  })

  it('keeps the dashboard as the default for other roles', () => {
    expect(getRoleHomePath({ role: ROLES.INSTRUCTOR })).toBe('/')
  })
})
