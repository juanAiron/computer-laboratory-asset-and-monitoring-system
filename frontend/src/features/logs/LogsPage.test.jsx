// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import api from '../../api/client'
import { LogsPage } from './LogsPage'

vi.mock('../../api/client', () => ({
  default: {
    get: vi.fn(),
  },
}))

beforeEach(() => {
  api.get.mockImplementation((path) => Promise.resolve({
    data: path.endsWith('/accounts')
      ? [{
        id: 12,
        category: 'accounts',
        action: 'USER_CREATED',
        actor_name: 'Super Administrator',
        actor_role: 'super_admin',
        entity_type: 'user',
        entity_id: 5,
        details: 'Created a custodian account',
        created_at: '2026-12-10T02:00:00Z',
      }]
      : [],
  }))
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('LogsPage', () => {
  it('loads categorized activity logs and filters them by search', async () => {
    render(
      <MemoryRouter>
        <LogsPage />
      </MemoryRouter>,
    )

    expect(await screen.findByText('User created')).toBeTruthy()
    expect(screen.getByText('Created a custodian account')).toBeTruthy()
    expect(screen.getByText('Super Administrator · Super Administrator')).toBeTruthy()
    await waitFor(() => expect(api.get).toHaveBeenCalledTimes(6))

    fireEvent.change(screen.getByRole('searchbox', { name: 'Search logs' }), {
      target: { value: 'custodian' },
    })
    expect(screen.getByText('User created')).toBeTruthy()

    fireEvent.change(screen.getByRole('searchbox', { name: 'Search logs' }), {
      target: { value: 'reservation' },
    })
    expect(screen.getByText('No logs match your search.')).toBeTruthy()
  })
})
