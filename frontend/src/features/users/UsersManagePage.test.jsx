// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../../api/client'
import { UsersManagePage } from './UsersManagePage'

const authState = vi.hoisted(() => ({
  user: { id: 1, role: 'super_admin' },
}))

vi.mock('../../api/client', () => ({
  default: {
    get: vi.fn(),
    patch: vi.fn(),
    post: vi.fn(),
    delete: vi.fn(),
  },
}))

vi.mock('../../hooks/useAuth', () => ({
  useAuth: () => ({ user: authState.user }),
}))

vi.mock('../../utils/i18n', () => ({
  useTranslation: () => ({ t: (value) => value }),
}))

beforeEach(() => {
  authState.user = { id: 1, role: 'super_admin' }
  api.get.mockResolvedValue({ data: [] })
  api.patch.mockResolvedValue({ data: {} })
  api.post.mockResolvedValue({ data: {} })
  api.delete.mockResolvedValue({ data: {} })
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.clearAllMocks()
})

describe('UsersManagePage', () => {
  it('filters users automatically after typing', async () => {
    render(<UsersManagePage />)
    const search = screen.getByRole('searchbox', { name: 'Search users' })

    fireEvent.change(search, { target: { value: 'student' } })

    await waitFor(() => {
      expect(api.get).toHaveBeenLastCalledWith('/users', {
        params: { search: 'student' },
      })
    })
  })

  it('does not render a password column or hash', async () => {
    const passwordHash = '$argon2id$example-hash'
    api.get.mockResolvedValue({
      data: [{
        id: 2,
        email: 'staff@example.invalid',
        full_name: 'Staff User',
        role: 'custodian',
        is_active: true,
        password_hash: passwordHash,
      }],
    })

    render(<UsersManagePage />)

    expect(await screen.findByText('Staff User')).toBeTruthy()
    expect(screen.queryByRole('columnheader', { name: 'Password' })).toBeNull()
    expect(screen.queryByText(passwordHash)).toBeNull()
  })

  it('shows each user profile photo beside their name', async () => {
    api.get.mockResolvedValue({
      data: [{
        id: 2,
        email: 'staff@example.invalid',
        full_name: 'Staff User',
        profile_photo_url: '/uploads/profiles/staff.png',
        role: 'custodian',
        is_active: true,
      }],
    })

    render(<UsersManagePage />)

    const avatar = await screen.findByRole('img', { name: 'Staff User profile photo' })
    expect(avatar.querySelector('img').getAttribute('src')).toBe('/uploads/profiles/staff.png')
  })

  it('displays the assigned department for each role', async () => {
    const roleDepartments = [
      { id: 2, full_name: 'Super Administrator Account', role: 'super_admin', expectedDepartment: 'ISTSD' },
      { id: 8, full_name: 'Administrator Account', role: 'administrator', expectedDepartment: 'ISTSD' },
      { id: 3, full_name: 'TRIL Adviser Account', role: 'tril_admin', expectedDepartment: 'CIS (TRIL)' },
      { id: 4, full_name: 'Department Head Account', role: 'dept_head', expectedDepartment: 'CIS' },
      { id: 5, full_name: 'Lab Custodian Account', role: 'custodian', expectedDepartment: 'ISTSD' },
      { id: 6, full_name: 'Instructor Account', role: 'instructor', expectedDepartment: 'CIS' },
      { id: 7, full_name: 'Student Account', role: 'student', expectedDepartment: 'CIS' },
    ]
    api.get.mockResolvedValue({
      data: roleDepartments.map(({ id, full_name, role }) => ({
        id,
        full_name,
        role,
        email: `${id}@example.invalid`,
        department: 'Other Department',
        is_active: true,
      })),
    })

    render(<UsersManagePage />)

    expect(await screen.findByText('Super Administrator Account')).toBeTruthy()
    expect(screen.getByRole('columnheader', { name: 'Department' })).toBeTruthy()
    expect(
      screen.getByRole('columnheader', { name: 'Status' }).classList.contains('text-center'),
    ).toBe(true)
    for (const { full_name, expectedDepartment } of roleDepartments) {
      const row = screen.getByText(full_name).closest('tr')
      expect(within(row).getByText(expectedDepartment)).toBeTruthy()
      expect(
        within(row).getByRole('combobox', { name: `Role for ${full_name}` })
          .classList.contains('w-[220px]'),
      ).toBe(true)
      expect(
        within(row).getByRole('button', { name: `Status for ${full_name}` })
          .classList.contains('min-w-[148px]'),
      ).toBe(true)
    }
  })

  it('labels super administrator accounts and disables their role and status controls', async () => {
    api.get.mockResolvedValue({
      data: [{
        id: 2,
        full_name: 'Super Administrator Account',
        email: 'admin@example.invalid',
        role: 'super_admin',
        is_active: true,
      }],
    })

    render(<UsersManagePage />)

    const row = (await screen.findByText('Super Administrator Account')).closest('tr')
    const rolePicker = within(row).getByRole('combobox', {
      name: 'Role for Super Administrator Account',
    })
    expect(rolePicker.textContent).toContain('Super Administrator')
    expect(rolePicker.disabled).toBe(true)
    expect(
      within(row).getByRole('button', { name: 'Status for Super Administrator Account' }).disabled,
    ).toBe(true)
  })

  it('disables role editing for Administrators while preserving their other admin actions', async () => {
    authState.user = { id: 1, role: 'administrator' }
    api.get.mockResolvedValue({
      data: [{
        id: 2,
        full_name: 'Staff User',
        email: 'staff@example.invalid',
        role: 'custodian',
        is_active: true,
        has_local_password: true,
      }],
    })

    render(<UsersManagePage />)
    const row = (await screen.findByText('Staff User')).closest('tr')
    expect(within(row).getByRole('combobox', { name: 'Role for Staff User' }).disabled).toBe(true)
    expect(within(row).getByRole('button', { name: 'Status for Staff User' }).disabled).toBe(false)
    fireEvent.click(within(row).getByRole('checkbox', { name: 'Select user Staff User' }))
    expect(screen.queryByRole('dialog', { name: 'Staff User' })).toBeNull()

    const toolbar = screen.getByRole('toolbar', { name: 'Bulk user actions' })
    expect(within(toolbar).getByRole('combobox', {
      name: 'Change role for selected users',
    }).disabled).toBe(true)
    expect(within(toolbar).getByRole('button', { name: 'Reset passwords (1)' })).toBeTruthy()
    expect(within(toolbar).queryByRole('button', { name: 'Delete selected (1)' })).toBeNull()
    expect(within(row).queryByRole('button', { name: 'Delete' })).toBeNull()
  })

  it('shows joined date and last active time in the user list', async () => {
    const joinedDate = '2024-02-14T00:00:00Z'
    const lastLogin = '2025-03-15T17:30:00Z'
    api.get.mockResolvedValue({
      data: [
        {
          id: 2,
          email: 'staff@example.invalid',
          full_name: 'Staff User',
          role: 'custodian',
          is_active: true,
          created_at: joinedDate,
          last_login_at: lastLogin,
        },
        {
          id: 3,
          email: 'new.user@example.invalid',
          full_name: 'New User',
          role: 'student',
          is_active: true,
          created_at: joinedDate,
          last_login_at: null,
        },
      ],
    })

    render(<UsersManagePage />)

    expect(await screen.findByText('Staff User')).toBeTruthy()
    expect(screen.getByRole('columnheader', { name: 'Joined Date' })).toBeTruthy()
    expect(screen.getByRole('columnheader', { name: 'Last Active' })).toBeTruthy()
    expect(screen.getAllByText(new Intl.DateTimeFormat(undefined, {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    }).format(new Date(joinedDate)))).toHaveLength(2)
    expect(screen.getByText(new Intl.DateTimeFormat(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }).format(new Date(lastLogin)))).toBeTruthy()
    expect(screen.getByText('Never')).toBeTruthy()
  })

  it('updates the displayed user count and label for the selected status filter', async () => {
    api.get.mockResolvedValue({
      data: [
        { id: 2, email: 'active.one@example.invalid', full_name: 'Active One', role: 'custodian', is_active: true },
        { id: 3, email: 'active.two@example.invalid', full_name: 'Active Two', role: 'student', is_active: true },
        { id: 4, email: 'inactive@example.invalid', full_name: 'Inactive User', role: 'student', is_active: false },
      ],
    })

    render(<UsersManagePage />)

    expect(await screen.findByText('Active One')).toBeTruthy()
    expect(screen.getByRole('status', { name: '3 Total users' })).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Filter users by status' }))
    fireEvent.click(screen.getByRole('option', { name: 'Active' }))
    expect(screen.getByRole('status', { name: '2 Total active users' })).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Filter users by status' }))
    fireEvent.click(screen.getByRole('option', { name: 'Inactive' }))
    expect(screen.getByRole('status', { name: '1 Total inactive users' })).toBeTruthy()
  })

  it('opens a user profile when their name is clicked', async () => {
    api.get.mockResolvedValue({
      data: [{
        id: 2,
        email: 'staff@example.invalid',
        full_name: 'Staff User',
        id_number: 'EMP-002',
        course_year: 'BSIT 2',
        department: 'CIS',
        office: 'Room 12',
        role: 'custodian',
        is_active: true,
      }],
    })

    render(<UsersManagePage />)
    const profileButton = await screen.findByRole('button', {
      name: 'View profile for Staff User',
    })
    expect(profileButton.closest('tr').className).toContain('hover:bg-gray-100')
    fireEvent.click(profileButton)

    const profile = await screen.findByRole('dialog', { name: 'Staff User' })
    expect(within(profile).getByText('staff@example.invalid')).toBeTruthy()
    expect(within(profile).getByText('EMP-002')).toBeTruthy()
    expect(within(profile).queryByText('Course / Year')).toBeNull()
    expect(within(profile).queryByText('BSIT 2')).toBeNull()
    expect(within(profile).getByText('Room 12')).toBeTruthy()
    fireEvent.click(within(profile).getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('dialog', { name: 'Staff User' })).toBeNull()
  })

  it('opens the user profile when a non-control area of their row is clicked', async () => {
    api.get.mockResolvedValue({
      data: [{
        id: 2,
        email: 'staff@example.invalid',
        full_name: 'Staff User',
        department: 'CIS',
        role: 'custodian',
        is_active: true,
      }],
    })

    render(<UsersManagePage />)
    const row = (await screen.findByText('Staff User')).closest('tr')
    fireEvent.click(within(row).getAllByText('staff@example.invalid')[0])

    expect(await screen.findByRole('dialog', { name: 'Staff User' })).toBeTruthy()
  })

  it('shows course and year for student profiles', async () => {
    api.get.mockResolvedValue({
      data: [{
        id: 2,
        email: 'student@example.invalid',
        full_name: 'Student User',
        course_year: 'BSIT 2',
        role: 'student',
        is_active: true,
      }],
    })

    render(<UsersManagePage />)
    fireEvent.click(await screen.findByRole('button', { name: 'View profile for Student User' }))

    const profile = await screen.findByRole('dialog', { name: 'Student User' })
    expect(within(profile).getByText('Course / Year')).toBeTruthy()
    expect(within(profile).getByText('BSIT 2')).toBeTruthy()
  })

  it('updates account status from the Status dropdown instead of action buttons', async () => {
    const activeAccount = {
      id: 2,
      email: 'staff@example.invalid',
      full_name: 'Staff User',
      role: 'custodian',
      is_active: true,
    }
    api.get
      .mockResolvedValueOnce({ data: [activeAccount] })
      .mockResolvedValueOnce({ data: [{ ...activeAccount, is_active: false }] })

    render(<UsersManagePage />)

    expect(await screen.findByText('Staff User')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Deactivate' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Activate' })).toBeNull()
    const statusButton = screen.getByRole('button', { name: 'Status for Staff User' })
    expect(statusButton.querySelector('.bg-fern')).toBeTruthy()
    fireEvent.click(statusButton)
    fireEvent.click(screen.getByRole('option', { name: 'Inactive' }))

    const confirmation = await screen.findByRole('dialog', { name: 'Confirm user change' })
    expect(within(confirmation).getByText('Active to Inactive')).toBeTruthy()
    expect(api.patch).not.toHaveBeenCalled()
    fireEvent.click(within(confirmation).getByRole('button', { name: 'Confirm' }))

    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith('/users/2', { is_active: false })
    })
  })

  it('asks for confirmation before changing a user role', async () => {
    api.get.mockResolvedValue({
      data: [{
        id: 2,
        email: 'staff@example.invalid',
        full_name: 'Staff User',
        role: 'administrator',
        is_active: true,
      }],
    })

    render(<UsersManagePage />)
    fireEvent.click(await screen.findByRole('combobox', { name: 'Role for Staff User' }))
    fireEvent.click(screen.getByRole('option', { name: 'Student' }))

    const confirmation = await screen.findByRole('dialog', { name: 'Confirm user change' })
    expect(within(confirmation).getByText('Administrator to Student')).toBeTruthy()
    expect(api.patch).not.toHaveBeenCalled()
    fireEvent.click(within(confirmation).getByRole('button', { name: 'Confirm' }))

    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith('/users/2', { role: 'student' })
    })
  })

  it('applies a bulk status change to every selected user after confirmation', async () => {
    api.get.mockResolvedValue({
      data: [
        {
          id: 2,
          email: 'staff@example.invalid',
          full_name: 'Staff User',
          role: 'custodian',
          is_active: true,
        },
        {
          id: 3,
          email: 'instructor@example.invalid',
          full_name: 'Instructor User',
          role: 'instructor',
          is_active: true,
        },
      ],
    })

    render(<UsersManagePage />)
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Select user Staff User' }))
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select user Instructor User' }))
    const toolbar = screen.getByRole('toolbar', { name: 'Bulk user actions' })
    const bulkRole = within(toolbar).getByRole('combobox', {
      name: 'Change role for selected users',
    })
    expect(bulkRole.textContent).toContain('Role')
    expect(bulkRole.parentElement.classList.contains('w-48')).toBe(true)
    const bulkStatus = within(toolbar).getByRole('button', {
      name: 'Change status for selected users',
    })
    expect(bulkStatus.textContent).toContain('Status')
    expect(bulkStatus.parentElement.classList.contains('w-40')).toBe(true)
    fireEvent.click(bulkStatus)
    fireEvent.click(screen.getByRole('option', { name: 'Inactive' }))

    const confirmation = await screen.findByRole('dialog', { name: 'Confirm bulk user change' })
    expect(api.patch).not.toHaveBeenCalled()
    fireEvent.click(within(confirmation).getByRole('button', { name: 'Apply to selected users' }))

    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith('/users/2', { is_active: false })
      expect(api.patch).toHaveBeenCalledWith('/users/3', { is_active: false })
    })
  })

  it('disables inline reset and delete actions whenever users are selected', async () => {
    api.get.mockResolvedValue({
      data: [
        {
          id: 2,
          email: 'staff@example.invalid',
          full_name: 'Staff User',
          role: 'custodian',
          is_active: true,
          has_local_password: true,
        },
        {
          id: 3,
          email: 'student@example.invalid',
          full_name: 'Student User',
          role: 'student',
          is_active: true,
          has_local_password: true,
        },
      ],
    })

    render(<UsersManagePage />)
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Select user Staff User' }))
    let toolbar = screen.getByRole('toolbar', { name: 'Bulk user actions' })
    expect(within(toolbar).getByRole('button', { name: 'Reset passwords (1)' }).disabled).toBe(false)
    expect(within(toolbar).getByRole('button', { name: 'Delete selected (1)' }).disabled).toBe(false)
    const staffRow = (await screen.findByText('Staff User')).closest('tr')
    expect(within(staffRow).getByRole('button', { name: 'Reset password' }).disabled).toBe(true)
    expect(within(staffRow).getByRole('button', { name: 'Delete' }).disabled).toBe(true)

    fireEvent.click(screen.getByRole('checkbox', { name: 'Select user Student User' }))

    toolbar = screen.getByRole('toolbar', { name: 'Bulk user actions' })
    expect(within(toolbar).getByRole('button', { name: 'Reset passwords (2)' }).disabled).toBe(false)
    expect(within(toolbar).getByRole('button', { name: 'Delete selected (2)' }).disabled).toBe(false)
    for (const name of ['Staff User', 'Student User']) {
      const row = (await screen.findByText(name)).closest('tr')
      expect(within(row).getByRole('button', { name: 'Reset password' }).disabled).toBe(true)
      expect(within(row).getByRole('button', { name: 'Delete' }).disabled).toBe(true)
    }
  })

  it('applies a bulk role change to every selected user after confirmation', async () => {
    api.get.mockResolvedValue({
      data: [
        {
          id: 2,
          email: 'staff@example.invalid',
          full_name: 'Staff User',
          role: 'custodian',
          is_active: true,
        },
        {
          id: 3,
          email: 'instructor@example.invalid',
          full_name: 'Instructor User',
          role: 'instructor',
          is_active: true,
        },
      ],
    })

    render(<UsersManagePage />)
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Select user Staff User' }))
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select user Instructor User' }))
    fireEvent.click(screen.getByRole('combobox', { name: 'Change role for selected users' }))
    fireEvent.click(screen.getByRole('option', { name: 'Student' }))

    const confirmation = await screen.findByRole('dialog', { name: 'Confirm bulk user change' })
    fireEvent.click(within(confirmation).getByRole('button', { name: 'Apply to selected users' }))

    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith('/users/2', { role: 'student' })
      expect(api.patch).toHaveBeenCalledWith('/users/3', { role: 'student' })
    })
  })

  it('resets passwords for selected accounts and displays each temporary password', async () => {
    api.get.mockResolvedValue({
      data: [
        {
          id: 2,
          email: 'staff@example.invalid',
          full_name: 'Staff User',
          role: 'custodian',
          is_active: true,
          has_local_password: true,
        },
        {
          id: 3,
          email: 'instructor@example.invalid',
          full_name: 'Instructor User',
          role: 'instructor',
          is_active: true,
          has_local_password: true,
        },
      ],
    })
    api.post.mockImplementation((path) => Promise.resolve({
      data: {
        temporary_password: path.includes('/2/')
          ? 'Staff!9sHk2VxQpL7a'
          : 'Instructor!9sHk2VxQpL7a',
      },
    }))

    render(<UsersManagePage />)
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Select user Staff User' }))
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select user Instructor User' }))
    fireEvent.click(screen.getByRole('button', { name: 'Reset passwords (2)' }))

    const confirmation = await screen.findByRole('dialog', { name: 'Confirm bulk password reset' })
    fireEvent.click(within(confirmation).getByRole('button', { name: 'Reset selected passwords' }))

    const results = await screen.findByRole('dialog', { name: 'Bulk password reset results' })
    expect(api.post).toHaveBeenCalledWith('/users/2/reset-password')
    expect(api.post).toHaveBeenCalledWith('/users/3/reset-password')
    expect(within(results).getByLabelText('Temporary password for Staff User').value)
      .toBe('Staff!9sHk2VxQpL7a')
    expect(within(results).getByLabelText('Temporary password for Instructor User').value)
      .toBe('Instructor!9sHk2VxQpL7a')
  })

  it('prevents selecting the administrator and deletes the other select-all accounts', async () => {
    api.get.mockResolvedValue({
      data: [
        {
          id: 1,
          email: 'admin@example.invalid',
          full_name: 'Super Administrator Account',
          role: 'super_admin',
          is_active: true,
        },
        {
          id: 2,
          email: 'staff@example.invalid',
          full_name: 'Staff User',
          role: 'custodian',
          is_active: true,
        },
        {
          id: 3,
          email: 'instructor@example.invalid',
          full_name: 'Instructor User',
          role: 'instructor',
          is_active: true,
        },
      ],
    })

    render(<UsersManagePage />)
    await screen.findByRole('checkbox', { name: 'Select user Staff User' })
    expect(
      screen.getByRole('checkbox', {
        name: 'Super Administrator account cannot be selected: Super Administrator Account',
      }).disabled,
    ).toBe(true)
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Select all selectable users' }))
    fireEvent.click(screen.getByRole('button', { name: 'Delete selected (2)' }))

    const confirmation = await screen.findByRole('dialog', { name: 'Confirm bulk account deletion' })
    fireEvent.click(within(confirmation).getByRole('button', { name: 'Delete selected accounts' }))

    await waitFor(() => {
      expect(api.delete).toHaveBeenCalledWith('/users/2')
      expect(api.delete).toHaveBeenCalledWith('/users/3')
      expect(api.delete).not.toHaveBeenCalledWith('/users/1')
    })
  })

  it('lets an administrator reset another local account and shows its one-time password', async () => {
    api.get.mockResolvedValue({
      data: [{
        id: 2,
        email: 'staff@example.invalid',
        full_name: 'Staff User',
        role: 'custodian',
        is_active: true,
        has_local_password: true,
      }],
    })
    api.post.mockResolvedValue({
      data: { temporary_password: 'Temp!9sHk2VxQpL7a' },
    })

    render(<UsersManagePage />)
    fireEvent.click(await screen.findByRole('button', { name: 'Reset password' }))

    const confirmation = await screen.findByRole('dialog', { name: 'Confirm password reset' })
    expect(api.post).not.toHaveBeenCalled()
    fireEvent.click(within(confirmation).getByRole('button', { name: 'Reset password' }))

    expect(await screen.findByRole('dialog', { name: 'Temporary password generated' })).toBeTruthy()
    expect(api.post).toHaveBeenCalledWith('/users/2/reset-password')
    expect(screen.getByLabelText('Temporary password').value).toBe('Temp!9sHk2VxQpL7a')
  })

  it('lets an administrator add a temporary local password to a Google-only student', async () => {
    api.get.mockResolvedValue({
      data: [{
        id: 2,
        email: 'student@slu.edu.ph',
        full_name: 'Student User',
        role: 'student',
        is_active: true,
        has_local_password: false,
      }],
    })
    api.post.mockResolvedValue({
      data: { temporary_password: 'Student!9sHk2VxQpL7a' },
    })

    render(<UsersManagePage />)
    fireEvent.click(await screen.findByRole('button', { name: 'Reset password' }))

    const confirmation = await screen.findByRole('dialog', { name: 'Confirm password reset' })
    expect(within(confirmation).getByText(/Google Sign-In will remain available/)).toBeTruthy()
    fireEvent.click(within(confirmation).getByRole('button', { name: 'Reset password' }))

    expect(await screen.findByRole('dialog', { name: 'Temporary password generated' })).toBeTruthy()
    expect(api.post).toHaveBeenCalledWith('/users/2/reset-password')
  })

  it('cancels the in-app reset confirmation without sending a request', async () => {
    api.get.mockResolvedValue({
      data: [{
        id: 2,
        email: 'staff@example.invalid',
        full_name: 'Staff User',
        role: 'custodian',
        is_active: true,
        has_local_password: true,
      }],
    })

    render(<UsersManagePage />)
    fireEvent.click(await screen.findByRole('button', { name: 'Reset password' }))

    const confirmation = await screen.findByRole('dialog', { name: 'Confirm password reset' })
    fireEvent.click(within(confirmation).getByRole('button', { name: 'Cancel' }))

    expect(screen.queryByRole('dialog', { name: 'Confirm password reset' })).toBeNull()
    expect(api.post).not.toHaveBeenCalled()
  })

  it('does not offer password reset to non-administrators', async () => {
    authState.user = { id: 1, role: 'tril_admin' }
    api.get.mockResolvedValue({
      data: [{
        id: 2,
        email: 'staff@example.invalid',
        full_name: 'Staff User',
        role: 'custodian',
        is_active: true,
        has_local_password: true,
      }],
    })

    render(<UsersManagePage />)

    expect(await screen.findByText('Staff User')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Reset password' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull()
  })

  it('lets a Super Administrator anonymize an account while retaining its history', async () => {
    api.get
      .mockResolvedValueOnce({
        data: [{
          id: 2,
          email: 'staff@example.invalid',
          full_name: 'Staff User',
          role: 'custodian',
          is_active: true,
          has_local_password: false,
        }],
      })
      .mockResolvedValueOnce({ data: [] })

    render(<UsersManagePage />)
    fireEvent.click(await screen.findByRole('button', { name: 'Delete' }))

    const confirmation = await screen.findByRole('dialog', { name: 'Confirm account deletion' })
    expect(within(confirmation).getByText(/Linked records and audit history will be retained/)).toBeTruthy()
    expect(api.delete).not.toHaveBeenCalled()
    fireEvent.click(within(confirmation).getByRole('button', { name: 'Delete account' }))

    await waitFor(() => {
      expect(api.delete).toHaveBeenCalledWith('/users/2')
      expect(screen.queryByText('Staff User')).toBeNull()
    })
  })

  it('filters and scrolls the user list using the inventory-style controls', async () => {
    api.get.mockResolvedValue({
      data: [
        {
          id: 2,
          id_number: 'S002',
          email: 'active.student@example.invalid',
          full_name: 'Active Student',
          course_year: 'BSIT 2',
          department: 'CIS',
          role: 'student',
          is_active: true,
        },
        {
          id: 3,
          id_number: 'S003',
          email: 'inactive.student@example.invalid',
          full_name: 'Inactive Student',
          course_year: 'BSIT 3',
          department: 'CIS',
          role: 'student',
          is_active: false,
        },
        {
          id: 4,
          id_number: 'C004',
          email: 'custodian@example.invalid',
          full_name: 'Lab Custodian',
          course_year: null,
          department: 'IT',
          role: 'custodian',
          is_active: true,
        },
      ],
    })

    render(<UsersManagePage />)

    expect(await screen.findByText('Active Student')).toBeTruthy()
    const userList = screen.getByRole('region', { name: 'User accounts list' })
    const scrollableRows = within(userList).getByRole('region', { name: 'Scrollable user rows' })
    expect(scrollableRows.className).toContain('overflow-y-auto')

    fireEvent.click(screen.getByRole('button', { name: 'More filters' }))
    fireEvent.click(screen.getByRole('combobox', { name: 'Filter users by department' }))
    expect(screen.getByRole('option', { name: 'CIS' })).toBeTruthy()
    expect(screen.getByRole('option', { name: 'CIS (TRIL)' })).toBeTruthy()
    expect(screen.getByRole('option', { name: 'ISTSD' })).toBeTruthy()
    expect(screen.queryByRole('option', { name: 'IT' })).toBeNull()
    fireEvent.click(screen.getByRole('option', { name: 'CIS' }))
    expect(within(userList).getByText('Active Student')).toBeTruthy()
    expect(within(userList).queryByText('custodian@example.invalid')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Filter by Student' }))
    expect(within(userList).queryByText('custodian@example.invalid')).toBeNull()
    expect(within(userList).getByText('Inactive Student')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Filter users by status' }))
    fireEvent.click(screen.getByRole('option', { name: 'Active' }))

    expect(within(userList).getByText('Active Student')).toBeTruthy()
    expect(within(userList).queryByText('Inactive Student')).toBeNull()
  })

  it('opens the add-user form from the action button', () => {
    render(<UsersManagePage />)

    fireEvent.click(screen.getByRole('button', { name: 'Add Users' }))

    const dialog = screen.getByRole('dialog', { name: 'Add user' })
    const role = within(dialog).getByRole('combobox', { name: 'User role' })
    const fullName = within(dialog).getByLabelText('Full name')
    expect(role.compareDocumentPosition(fullName) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('does not show Add Users for Department Heads', () => {
    authState.user = { id: 2, role: 'dept_head' }

    render(<UsersManagePage />)

    expect(screen.queryByRole('button', { name: 'Add Users' })).toBeNull()
  })

  it('does not show the Action column for Department Heads', async () => {
    authState.user = { id: 2, role: 'dept_head' }
    api.get.mockResolvedValue({
      data: [{
        id: 3,
        email: 'student@example.invalid',
        full_name: 'Student User',
        role: 'student',
        is_active: true,
      }],
    })

    render(<UsersManagePage />)

    await screen.findByText('Student User')
    expect(screen.queryByRole('columnheader', { name: 'Action' })).toBeNull()
  })

  it('does not show the Action column for TRIL Administrators', async () => {
    authState.user = { id: 2, role: 'tril_admin' }
    api.get.mockResolvedValue({
      data: [{
        id: 3,
        email: 'student@example.invalid',
        full_name: 'Student User',
        role: 'student',
        is_active: true,
      }],
    })

    render(<UsersManagePage />)

    await screen.findByText('Student User')
    expect(screen.queryByRole('columnheader', { name: 'Action' })).toBeNull()
  })

  it('removes administrator role choices for a TRIL Coordinator', () => {
    authState.user = { id: 2, role: 'tril_admin' }
    api.get.mockResolvedValue({
      data: [{
        id: 3,
        email: 'student@example.invalid',
        full_name: 'Student User',
        role: 'student',
        is_active: true,
      }],
    })

    render(<UsersManagePage />)
    fireEvent.click(screen.getByRole('button', { name: 'Add Users' }))

    const dialog = screen.getByRole('dialog', { name: 'Add user' })
    const role = within(dialog).getByRole('combobox', { name: 'User role' })
    expect(within(role).queryByRole('option', { name: 'Super Administrator' })).toBeNull()
    expect(within(role).queryByRole('option', { name: 'Administrator' })).toBeNull()
  })

  it('requires course and year for students, but not other roles', async () => {
    render(<UsersManagePage />)
    fireEvent.click(screen.getByRole('button', { name: 'Add Users' }))

    const courseYear = screen.getByLabelText(/Course & year/)
    expect(courseYear.required).toBe(true)

    fireEvent.click(screen.getByRole('combobox', { name: 'User role' }))
    fireEvent.click(screen.getByRole('option', { name: 'TRIL Coordinator' }))
    expect(courseYear.required).toBe(false)
  })

  it('keeps inactivity review management in the notification center', async () => {
    render(<UsersManagePage />)

    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith('/users', { params: undefined })
    })
    expect(screen.queryByText('Inactive account reviews')).toBeNull()
    expect(api.get).not.toHaveBeenCalledWith('/users/inactivity-reviews')
  })

  it('creates an account and refreshes the current user list', async () => {
    render(<UsersManagePage />)
    fireEvent.click(screen.getByRole('button', { name: 'Add Users' }))
    fireEvent.change(screen.getByLabelText('Full name'), {
      target: { value: 'New Student' },
    })
    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'new.student@slu.edu.ph' },
    })
    fireEvent.change(screen.getByLabelText(/Course & year/), {
      target: { value: 'BSIT 2' },
    })

    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Add user' }))

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith('/users', {
        full_name: 'New Student',
        email: 'new.student@slu.edu.ph',
        id_number: null,
        course_year: 'BSIT 2',
        role: 'student',
      })
      expect(screen.queryByRole('dialog', { name: 'Add user' })).toBeNull()
    })
  })
})
