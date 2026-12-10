// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { RequiredPasswordChangePage } from './RequiredPasswordChangePage'

const authState = vi.hoisted(() => ({
  user: { role: 'student' },
  changePassword: vi.fn(),
}))

vi.mock('../../hooks/useAuth', () => ({
  useAuth: () => authState,
}))

vi.mock('../../utils/i18n', () => ({
  useTranslation: () => ({ t: (value) => value }),
}))

beforeEach(() => {
  authState.changePassword.mockResolvedValue({})
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('RequiredPasswordChangePage', () => {
  it('updates the password using the temporary credential and returns to the role home', async () => {
    render(
      <MemoryRouter initialEntries={['/password-change']}>
        <Routes>
          <Route path="/password-change" element={<RequiredPasswordChangePage />} />
          <Route path="/reserve" element={<p>Student home</p>} />
        </Routes>
      </MemoryRouter>,
    )

    fireEvent.change(screen.getByLabelText('Temporary password'), {
      target: { value: 'Temporary1!' },
    })
    fireEvent.change(screen.getByLabelText('New Password'), {
      target: { value: 'NewPassword2' },
    })
    fireEvent.change(screen.getByLabelText('Confirm New Password'), {
      target: { value: 'NewPassword2' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Set new password' }))

    await waitFor(() => {
      expect(authState.changePassword).toHaveBeenCalledWith({
        current_password: 'Temporary1!',
        new_password: 'NewPassword2',
        confirm_password: 'NewPassword2',
      })
    })
    expect(await screen.findByText('Student home')).toBeTruthy()
  })

  it('does not submit a password that fails the current policy', async () => {
    render(
      <MemoryRouter>
        <RequiredPasswordChangePage />
      </MemoryRouter>,
    )

    fireEvent.change(screen.getByLabelText('Temporary password'), {
      target: { value: 'Temporary1!' },
    })
    fireEvent.change(screen.getByLabelText('New Password'), {
      target: { value: 'weak' },
    })
    fireEvent.change(screen.getByLabelText('Confirm New Password'), {
      target: { value: 'weak' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Set new password' }))

    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(authState.changePassword).not.toHaveBeenCalled()
  })
})
