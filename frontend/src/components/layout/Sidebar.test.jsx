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
      expect(screen.queryByRole('link', { name: 'My Borrowed Items' })).toBeNull()
    },
  )
})
