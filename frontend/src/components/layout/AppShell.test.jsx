// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import api from '../../api/client'
import { AppShell } from './AppShell'

vi.mock('../../api/client', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
  },
}))

vi.mock('../../hooks/useAuth', () => ({
  useAuth: () => ({
    user: { id: 1, role: 'super_admin', full_name: 'Super Administrator' },
    logout: vi.fn(),
  }),
}))

vi.mock('../../utils/i18n', () => ({
  useTranslation: () => ({ t: (value) => value }),
}))

vi.mock('../../utils/theme', () => ({
  getThemePreference: () => 'light',
}))

vi.mock('./MobileNav', () => ({ MobileNav: () => null }))
vi.mock('./Sidebar', () => ({ Sidebar: () => null }))

beforeEach(() => {
  api.get.mockImplementation((path) => {
    if (path === '/notifications/overview') {
      return Promise.resolve({
        data: {
          inactive_account_count: 1,
          unread_activity_count: 1,
          categories: [{
            category: 'assets',
            label: 'Asset changes',
            unread_count: 1,
          }],
        },
      })
    }
    if (path === '/users/inactivity-reviews') {
      return Promise.resolve({
        data: [{
          id: 4,
          inactive_since: '2022-01-01T12:00:00Z',
          account_name_snapshot: 'Inactive Demo User',
          account_email_snapshot: 'inactive-demo@example.invalid',
          last_login_at: '2022-01-01T12:00:00Z',
          detected_at: '2026-01-01T12:00:00Z',
          status: 'pending',
        }],
      })
    }
    if (path === '/users/inactivity-reviews/4/activity') {
      return Promise.resolve({
        data: Array.from({ length: 20 }, (_, index) => ({
          id: index + 1,
          action: `DEMO_SAMPLE_ACTION_${index + 1}`,
          entity_type: 'demo activity',
          entity_id: null,
          details: `Sample activity ${index + 1}`,
          created_at: '2022-01-01T12:00:00Z',
        })),
      })
    }
    if (path === '/notifications/activity/assets') {
      return Promise.resolve({
        data: [{
          id: 8,
          category: 'assets',
          action: 'ASSET_UPDATED',
          is_read: false,
          actor_name: 'Lab Custodian',
          actor_role: 'custodian',
          entity_type: 'asset',
          entity_id: 3,
          details: 'Updated workstation details',
          created_at: '2026-01-01T12:00:00Z',
        }],
      })
    }
    if (path === '/notifications/activity/schedules') {
      return Promise.resolve({
        data: [{
          id: 9,
          category: 'schedules',
          action: 'CLASS_SCHEDULE_CREATED',
          is_read: false,
          actor_name: 'Department Head',
          actor_role: 'dept_head',
          entity_type: 'class_schedule',
          entity_id: 7,
          details: 'IT 411 added to CIS-LAB-1',
          created_at: '2026-01-02T12:00:00Z',
        }],
      })
    }
    return Promise.resolve({ data: [] })
  })
  api.post.mockResolvedValue({ data: null })
  vi.stubGlobal('matchMedia', vi.fn(() => ({
    matches: false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  })))
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

describe('AppShell notification center', () => {
  it.each(['/assets', '/loans', '/sessions'])(
    'uses the full available content width on %s',
    (path) => {
      render(
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route element={<AppShell />}>
              <Route path={path} element={<div>Page content</div>} />
            </Route>
          </Routes>
        </MemoryRouter>,
      )

      const main = screen.getByRole('main')
      expect(main.className).toContain('max-w-none')
      expect(main.className).not.toContain('max-w-7xl')
    },
  )

  it('constrains the reservation page to keep its queue scrolling within the viewport', () => {
    render(
      <MemoryRouter initialEntries={['/loans']}>
        <Routes>
          <Route element={<AppShell />}>
            <Route path="/loans" element={<div>Reservation queue</div>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    )

    expect(screen.getByRole('main').className).toContain('min-h-0 overflow-hidden')
  })

  it('opens the full account review panel from the notification row', async () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route element={<AppShell />}>
            <Route path="/" element={<div>Dashboard</div>} />
            <Route path="/users" element={<div>User management</div>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    )

    const notificationButton = await screen.findByRole('button', { name: /Open notifications/ })
    fireEvent.click(notificationButton)

    expect(await screen.findByRole('dialog', { name: 'Notifications' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Review User Account/ }))

    const reviewDialog = await screen.findByRole('dialog', { name: 'Review User Account' })
    expect(reviewDialog.className).toContain('max-w-5xl')
    expect(screen.getByText('Inactive account reviews')).toBeTruthy()
    expect(screen.getByText('Inactive Demo User')).toBeTruthy()
    expect(screen.getByText('inactive-demo@example.invalid')).toBeTruthy()
    expect(screen.getByText(/Last login: January 1, 2022/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Reactivate' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Delete' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'View account logs' })).toBeTruthy()
    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/users/inactivity-reviews'))
  })

  it('opens account logs and confirmation dialogs inside notification review management', async () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route element={<AppShell />}>
            <Route path="/" element={<div>Dashboard</div>} />
            <Route path="/users" element={<div>User management</div>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    )

    fireEvent.click(await screen.findByRole('button', { name: /Open notifications/ }))
    fireEvent.click(await screen.findByRole('button', { name: /Review User Account/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'View account logs' }))

    const logDialog = await screen.findByRole('dialog', { name: 'Account action log' })
    expect(await within(logDialog).findByText('Sample activity 20')).toBeTruthy()
    expect(within(logDialog).getAllByRole('listitem')).toHaveLength(20)

    fireEvent.click(within(logDialog).getByRole('button', { name: 'Close account action log' }))
    fireEvent.animationEnd(logDialog)
    fireEvent.click(await screen.findByRole('button', { name: 'Delete' }))

    const confirmation = await screen.findByRole('alertdialog', { name: 'Delete this account?' })
    expect(within(confirmation).getByText(/Records and logs stay/)).toBeTruthy()
    fireEvent.click(within(confirmation).getByRole('button', { name: 'Delete' }))

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith('/users/inactivity-reviews/4/resolve', {
        decision: 'anonymize',
      })
    })
  })

  it('lists each activity as a separated notification with its category', async () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route element={<AppShell />}>
            <Route path="/" element={<div>Dashboard</div>} />
            <Route path="/users" element={<div>User management</div>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    )

    fireEvent.click(await screen.findByRole('button', { name: /Open notifications/ }))
    expect(await screen.findByRole('button', { name: /Asset updated/ })).toBeTruthy()
    expect(screen.getByRole('button', { name: /Class schedule added/ })).toBeTruthy()
    expect(screen.getByText('Assets')).toBeTruthy()
    expect(screen.getByText('Schedules')).toBeTruthy()
    expect(screen.getByRole('list').className).toContain('divide-y')

    fireEvent.click(screen.getByRole('button', { name: /Asset updated/ }))

    expect(await screen.findByRole('dialog', { name: 'Asset updated' })).toBeTruthy()
    expect((await screen.findAllByText('Updated workstation details')).length).toBeGreaterThan(0)
    expect(screen.getAllByText('Lab Custodian · Lab Custodian').length).toBeGreaterThan(0)
    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith('/notifications/activity/assets')
      expect(api.post).toHaveBeenCalledWith('/notifications/activity/assets/8/read')
    })
  })
})
