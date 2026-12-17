// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import { Sidebar } from './Sidebar'

vi.mock('../../hooks/useAuth', () => ({
  useAuth: vi.fn(),
}))

vi.mock('../../utils/i18n', () => ({
  useTranslation: () => ({ t: (value) => value }),
}))

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('Sidebar', () => {
  it.each(['super_admin', 'administrator'])(
    'shows admin navigation for the %s role',
    (role) => {
      useAuth.mockReturnValue({
        user: { role },
      })

      render(
        <MemoryRouter>
          <Sidebar />
        </MemoryRouter>,
      )

      expect(screen.getByRole('link', { name: 'Logs' }).getAttribute('href')).toBe('/logs')
      expect(screen.getByRole('link', { name: 'Users' }).getAttribute('href')).toBe('/users')
      expect(screen.queryByRole('link', { name: 'My Borrowed Items' })).toBeNull()
    },
  )

  it.each(['tril_admin', 'dept_head', 'custodian'])(
    'hides the Users link for the %s role',
    (role) => {
      useAuth.mockReturnValue({ user: { role } })

      render(
        <MemoryRouter>
          <Sidebar />
        </MemoryRouter>,
      )

      expect(screen.queryByRole('link', { name: 'Users' })).toBeNull()
    },
  )

  it('hides repair tickets and reports from the TRIL Administrator sidebar', () => {
    useAuth.mockReturnValue({ user: { role: 'tril_admin' } })

    render(
      <MemoryRouter>
        <Sidebar />
      </MemoryRouter>,
    )

    expect(screen.queryByRole('link', { name: 'Users & Roster' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Repair Tickets' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Reports & QR' })).toBeNull()
  })
})
