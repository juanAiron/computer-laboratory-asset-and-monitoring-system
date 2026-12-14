// @vitest-environment jsdom

import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import api from '../../api/client'
import { ClassSessionsPage } from './ClassSessionsPage'

const authState = vi.hoisted(() => ({
  user: { id: 1, role: 'super_admin' },
}))

vi.mock('../../api/client', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
  },
}))

vi.mock('../../hooks/useAuth', () => ({
  useAuth: () => ({ user: authState.user }),
}))

vi.mock('../../utils/i18n', () => ({
  useTranslation: () => ({ t: (value) => value }),
}))

const custodians = [
  { id: 20, full_name: 'Custodian One', role: 'custodian', is_active: true },
  { id: 21, full_name: 'Custodian Two', role: 'custodian', is_active: true },
  { id: 22, full_name: 'Custodian Three', role: 'custodian', is_active: true },
]

let queryClient

function renderPage(role) {
  authState.user = { id: 1, role }
  queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  })

  return render(
    <MemoryRouter>
      <QueryClientProvider client={queryClient}>
        <ClassSessionsPage />
      </QueryClientProvider>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  api.get.mockImplementation(async (path) => {
    if (path === '/labs') {
      return {
        data: [
          { id: 1, code: 'D522', name: 'D522' },
          { id: 2, code: 'D422', name: 'D422' },
        ],
      }
    }
    if (path === '/sessions/floor-custodians') {
      return {
        data: [
          {
            floor_number: 4,
            custodians: [],
          },
          {
            floor_number: 5,
            custodians: custodians.slice(0, 2).map(({ id, full_name }) => ({
              id,
              full_name,
            })),
          },
        ],
      }
    }
    if (path === '/sessions/schedules') return { data: [] }
    if (path === '/users/instructors') return { data: [] }
    if (path === '/users') return { data: custodians }
    throw new Error(`Unexpected API request: ${path}`)
  })
  api.put.mockResolvedValue({ data: {} })
})

afterEach(() => {
  cleanup()
  queryClient?.clear()
  vi.clearAllMocks()
})

describe('ClassSessionsPage floor custodians', () => {
  it('keeps the schedule form modal over the page and requires an explicit close', async () => {
    renderPage('super_admin')

    const addScheduleButton = await screen.findByRole('button', {
      name: 'Add schedule',
    })
    addScheduleButton.focus()
    fireEvent.click(addScheduleButton)

    const dialog = await screen.findByRole('dialog', { name: 'Add schedule' })
    expect(dialog.parentElement.parentElement).toBe(document.body)
    expect(document.body.style.overflow).toBe('hidden')
    expect(dialog.contains(document.activeElement)).toBe(true)

    fireEvent.mouseDown(dialog.parentElement)
    expect(screen.getByRole('dialog', { name: 'Add schedule' })).toBe(dialog)

    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true })
    expect(dialog.contains(document.activeElement)).toBe(true)

    fireEvent.keyDown(window, { key: 'Escape' })
    await waitFor(() => {
      expect(document.body.style.overflow).not.toBe('hidden')
      expect(document.activeElement).toBe(addScheduleButton)
    })
  })

  it('displays assigned custodians to Administrators without management controls', async () => {
    renderPage('administrator')

    expect(await screen.findByText('Custodian One, Custodian Two')).toBeTruthy()
    const custodianInfo = screen.getByRole('region', { name: 'Floor custodians' })
    const scheduleCard = custodianInfo.closest('.room-schedule-transition')
    expect(scheduleCard).not.toBeNull()
    expect(within(scheduleCard).getByRole('heading', { name: 'D522' })).toBeTruthy()
    expect(
      screen.queryByRole('button', { name: 'Manage custodians for 5th Floor' }),
    ).toBeNull()
    expect(api.get).not.toHaveBeenCalledWith('/users', expect.anything())
  })

  it('lets Super Administrators assign multiple custodians to a floor', async () => {
    renderPage('super_admin')

    fireEvent.click(await screen.findByRole('button', {
      name: 'Manage custodians for 5th Floor',
    }))

    const dialog = await screen.findByRole('dialog', {
      name: 'Manage floor custodians',
    })
    const firstCustodian = await within(dialog).findByRole('checkbox', {
      name: 'Custodian One',
    })
    const secondCustodian = within(dialog).getByRole('checkbox', {
      name: 'Custodian Two',
    })
    const thirdCustodian = within(dialog).getByRole('checkbox', {
      name: 'Custodian Three',
    })
    expect(firstCustodian.checked).toBe(true)
    expect(secondCustodian.checked).toBe(true)
    expect(thirdCustodian.checked).toBe(false)

    fireEvent.click(thirdCustodian)
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save custodians' }))

    await waitFor(() => {
      expect(api.put).toHaveBeenCalledWith('/sessions/floor-custodians/5', {
        custodian_ids: [20, 21, 22],
      })
    })
  })
})
