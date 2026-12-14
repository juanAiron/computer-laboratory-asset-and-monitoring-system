// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import api from '../../api/client'
import { createLogsCsv, LogsPage } from './LogsPage'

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
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

function mockCsvDownload() {
  const downloads = []
  const NativeURL = globalThis.URL
  class MockURL extends NativeURL {}
  MockURL.createObjectURL = vi.fn(() => 'blob:logs')
  MockURL.revokeObjectURL = vi.fn()
  vi.stubGlobal('URL', MockURL)
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function click() {
    downloads.push(this.download)
  })
  return downloads
}

describe('LogsPage', () => {
  it('creates an Excel-friendly CSV with escaped and formula-safe cells', () => {
    const csv = createLogsCsv([{
      created_at: '2026-12-10T02:00:00Z',
      action: 'USER_UPDATED',
      category: 'accounts',
      actor_name: 'Alice "A"',
      actor_role: 'student',
      entity_type: 'user',
      entity_id: 5,
      details: '=SUM(1,1)',
    }])

    expect(csv).toBe(
      '\uFEFF"Date & Time","Activity","Category","Performed By","Details"\r\n'
      + '"2026-12-10T02:00:00Z","User updated","Accounts","Alice ""A"" · Student","\'=SUM(1,1)"',
    )
  })

  it('loads categorized activity logs and filters them by search', async () => {
    render(
      <MemoryRouter>
        <LogsPage />
      </MemoryRouter>,
    )

    expect(await screen.findByText('User created')).toBeTruthy()
    expect(screen.getByRole('status', { name: '1 Total logs' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Archive logs' }).disabled).toBe(false)
    expect(screen.queryByText('Review recent actions performed across the system.')).toBeNull()
    expect(screen.queryByRole('heading', { name: 'System Logs' })).toBeNull()
    expect(screen.getByRole('region', { name: 'System logs table' })).toBeTruthy()
    expect(screen.getByText('User created').closest('tr').className).not.toContain('hover:bg-')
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
    expect(screen.getByText('No logs match your filters.')).toBeTruthy()
    expect(screen.getByRole('status', { name: '0 Total logs' })).toBeTruthy()

    fireEvent.change(screen.getByRole('searchbox', { name: 'Search logs' }), {
      target: { value: '' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Filter by Student' }))
    expect(screen.getByText('No logs match your filters.')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Filter by Student' }))
    expect(screen.getByText('User created')).toBeTruthy()
  })

  it('archives the shown logs and retains them by default', async () => {
    const downloads = mockCsvDownload()
    render(
      <MemoryRouter>
        <LogsPage />
      </MemoryRouter>,
    )

    expect(await screen.findByText('User created')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Archive logs' }))

    const dialog = await screen.findByRole('dialog', { name: 'Archive system logs' })
    expect(dialog.textContent).toContain('TRIL_PORTAL_LOGS.csv')
    expect(dialog.textContent).toContain("Your browser's Downloads folder")
    expect(screen.getByRole('radio', { name: /Keep logs in the table/ }).checked).toBe(true)

    fireEvent.click(within(dialog).getByRole('button', { name: 'Archive logs' }))

    expect(downloads).toEqual(['TRIL_PORTAL_LOGS.csv'])
    expect(screen.getByText('User created')).toBeTruthy()
  })

  it('clears archived logs from the current table view without deleting audit records', async () => {
    const downloads = mockCsvDownload()
    render(
      <MemoryRouter>
        <LogsPage />
      </MemoryRouter>,
    )

    expect(await screen.findByText('User created')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Archive logs' }))
    const dialog = await screen.findByRole('dialog', { name: 'Archive system logs' })
    fireEvent.click(within(dialog).getByRole('radio', { name: /Clear archived logs from this table/ }))
    fireEvent.click(within(dialog).getByRole('button', { name: 'Archive logs' }))

    expect(downloads).toEqual(['TRIL_PORTAL_LOGS.csv'])
    expect(screen.queryByText('User created')).toBeNull()
    expect(screen.getByRole('status', { name: '0 Total logs' })).toBeTruthy()
    expect(api.get).toHaveBeenCalledTimes(6)
  })

  it('uses the selected month as a server-side date-time range', async () => {
    render(
      <MemoryRouter>
        <LogsPage />
      </MemoryRouter>,
    )

    expect(await screen.findByText('User created')).toBeTruthy()
    expect(screen.queryByLabelText('Filter logs by month')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /More filters/ }))
    expect(await screen.findByRole('region', { name: 'Additional log filters' })).toBeTruthy()
    const selectedYear = new Date().getFullYear()
    fireEvent.click(screen.getByRole('combobox', { name: 'Filter logs by month' }))
    fireEvent.click(screen.getByRole('option', { name: 'December' }))
    expect(screen.getByRole('region', { name: 'Additional log filters' })).toBeTruthy()

    await waitFor(() => {
      const filteredCalls = api.get.mock.calls.filter(([, options]) => options?.params)
      expect(filteredCalls).toHaveLength(6)
      expect(filteredCalls[0][1].params.start_at).toBeTruthy()
      expect(filteredCalls[0][1].params.end_at).toBeTruthy()
    })
    expect(screen.getByRole('button', { name: 'Filter logs from date' }).textContent).toBe('12/01/' + selectedYear)
    expect(screen.getByRole('button', { name: 'Filter logs to date' }).textContent).toBe('12/31/' + selectedYear)
    fireEvent.click(screen.getByRole('button', { name: 'To time: 11:59 PM' }))
    const lastMinute = await screen.findByRole('option', { name: '11:59 PM' })
    expect(lastMinute).toBeTruthy()
    fireEvent.keyDown(lastMinute, { key: 'Escape' })

    fireEvent.change(screen.getByRole('searchbox', { name: 'Search logs' }), {
      target: { value: 'custodian' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Filter by Student' }))
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }))

    expect(screen.getByRole('searchbox', { name: 'Search logs' }).value).toBe('')
    expect(screen.getByRole('button', { name: 'Filter by Student' }).getAttribute('aria-pressed')).toBe('false')
    expect(screen.getByRole('combobox', { name: 'Filter logs by month' }).textContent).toContain('Select month')
    expect(screen.getByRole('button', { name: 'Filter logs from date' }).textContent).toBe('mm/dd/yyyy')
    expect(screen.getByRole('button', { name: 'Filter logs to date' }).textContent).toBe('mm/dd/yyyy')
  })
})
