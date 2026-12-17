// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../../api/client'
import { ToastProvider } from '../../components/ui/ToastProvider'
import { useAuth } from '../../hooks/useAuth'
import { BorrowManagePage } from './BorrowManagePage'

vi.mock('../../api/client', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
  },
}))

vi.mock('../../hooks/useAuth', () => ({
  useAuth: vi.fn(),
}))

const reservation = {
  id: 21,
  lab_code: 'D526',
  lab_name: 'D-526',
  course_name: 'BSIT 2',
  activity_type: 'IT Project-related',
  purpose: 'Capstone planning',
  requester_name: 'Juan Dela Cruz',
  requester_role: 'student',
  attendee_count: 12,
  department: 'IT/CS',
  endorser_name: 'Professor Example',
  start_at: '2026-12-08T09:00:00',
  end_at: '2026-12-08T11:00:00',
  equipment_brought: 'Laptop',
  remarks: 'Please prepare the projector.',
  participants: [
    { id_number: '223001', name: 'Juan Dela Cruz' },
    ...Array.from({ length: 11 }, (_, index) => ({
      id_number: String(9000001 + index),
      name: `Demo Student ${index + 1}`,
    })),
  ],
}
const secondReservation = {
  ...reservation,
  id: 22,
  lab_code: 'D524',
  lab_name: 'D-524',
  activity_type: 'Research-related',
  purpose: 'Research activity',
  requester_name: 'Prof. Ana Example',
  requester_role: 'instructor',
  department: 'MMA',
}

beforeEach(() => {
  useAuth.mockReturnValue({ user: { role: 'tril_admin' } })
  api.get.mockImplementation((path) => Promise.resolve({
    data: path === '/labs/reservations/requests' ? [reservation] : [],
  }))
  api.post.mockResolvedValue({ data: {} })
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('BorrowManagePage', () => {
  it('shows reservation and equipment audit activity together in History', async () => {
    api.get.mockImplementation((path) => Promise.resolve({
      data: path === '/labs/reservations/history'
        ? [{
          id: 8,
          action: 'LAB_RESERVATION_APPROVED',
          actor_name: 'TRIL Coordinator',
          actor_role: 'tril_admin',
          entity_id: 21,
          details: 'Approved lab reservation for D526',
          created_at: '2026-12-17T02:00:00Z',
        }]
        : path === '/borrow/history'
          ? [{
            id: 12,
            action: 'BORROW_REQUEST_APPROVED',
            actor_name: 'Lab Custodian',
            actor_role: 'custodian',
            entity_type: 'borrow_request',
            entity_id: 31,
            details: 'Approved request for KB-02',
            created_at: '2026-12-17T03:00:00Z',
          }]
        : path === '/labs/reservations/requests'
          ? [reservation]
          : [],
    }))

    render(
      <ToastProvider>
        <BorrowManagePage />
      </ToastProvider>,
    )

    fireEvent.click(await screen.findByRole('button', { name: /History/ }))
    expect(screen.queryByRole('button', { name: /Equipment history/ })).toBeNull()
    const historyTable = await screen.findByRole('region', { name: 'History table' })
    expect(within(historyTable).getByRole('columnheader', { name: 'Date & time' })).toBeTruthy()
    expect(within(historyTable).getByRole('columnheader', { name: 'Type' })).toBeTruthy()
    expect(within(historyTable).getByText('Reservation approved')).toBeTruthy()
    expect(within(historyTable).getByText('TRIL Coordinator')).toBeTruthy()
    expect(within(historyTable).getByText('Approved lab reservation for D526')).toBeTruthy()
    expect(within(historyTable).getByText('Reservation #21')).toBeTruthy()
    expect(within(historyTable).getByText('Equipment request approved')).toBeTruthy()
    expect(within(historyTable).getByText('Lab Custodian')).toBeTruthy()
    expect(within(historyTable).getByText('Approved request for KB-02')).toBeTruthy()
    expect(within(historyTable).getByText('Request #31')).toBeTruthy()

    fireEvent.change(screen.getByRole('searchbox', {
      name: 'Search reservation and equipment history',
    }), {
      target: { value: 'denied' },
    })
    expect(within(historyTable).getByText('No activities match your search.')).toBeTruthy()
  })

  it('does not show the Actions column for Department Heads', async () => {
    useAuth.mockReturnValue({ user: { role: 'dept_head' } })

    render(
      <ToastProvider>
        <BorrowManagePage />
      </ToastProvider>,
    )

    const tableRegion = await screen.findByRole('region', {
      name: 'Lab reservation requests table',
    })
    expect(within(tableRegion).queryByRole('columnheader', { name: 'Actions' })).toBeNull()
    expect(within(tableRegion).queryByRole('button', { name: 'Approve reservation 21' })).toBeNull()
    expect(within(tableRegion).queryByRole('button', { name: 'Deny reservation 21' })).toBeNull()
  })

  it('shows lab reservations in a table with expandable details and review actions', async () => {
    render(
      <ToastProvider>
        <BorrowManagePage />
      </ToastProvider>,
    )

    const tableRegion = await screen.findByRole('region', {
      name: 'Lab reservation requests table',
    })
    const reservationCount = screen.getByRole('status', { name: '1 lab reservations' })
    expect(reservationCount.firstElementChild.className).toContain('text-evergreen')
    expect(reservationCount.firstElementChild.className).not.toContain('bg-evergreen')
    expect(reservationCount.firstElementChild.className).not.toContain('rounded-full')
    expect(within(tableRegion).getByRole('region', {
      name: 'Scrollable lab reservation rows',
    })).toBeTruthy()
    expect(within(tableRegion).getByRole('columnheader', { name: 'Lab' })).toBeTruthy()
    expect(within(tableRegion).getByRole('columnheader', { name: 'Actions' })).toBeTruthy()
    expect(within(tableRegion).queryByRole('columnheader', { name: 'Details' })).toBeNull()
    const actionColumns = tableRegion.querySelectorAll('colgroup col:nth-child(6)')
    expect(actionColumns).toHaveLength(2)
    expect(Array.from(actionColumns).every((column) => column.className === 'w-36')).toBe(true)
    expect(within(tableRegion).getByText('D526')).toBeTruthy()
    expect(screen.queryByRole('region', { name: 'Details for reservation 21' })).toBeNull()

    const row = within(tableRegion).getByRole('row', { name: /D526/ })
    fireEvent.click(within(row).getByText('D526'))

    let details = await screen.findByRole('region', {
      name: 'Details for reservation 21',
    })
    expect(within(details).getByText('Please prepare the projector.')).toBeTruthy()
    expect(within(details).getByText('223001')).toBeTruthy()
    expect(within(details).getByText(/Juan Dela Cruz/)).toBeTruthy()
    expect(within(details).getByText('Participants')).toBeTruthy()
    expect(within(details).getByText(/Demo Student 11/)).toBeTruthy()
    const participantsHeading = within(details).getByText('Participants')
    const participantsSection = participantsHeading.parentElement.parentElement
    expect(participantsSection.className).toContain('col-span-5')
    expect(participantsSection.className).toContain('row-start-2')
    expect(participantsSection.textContent).toContain('12')
    const participantsList = within(details).getByRole('list')
    expect(participantsList.className).toContain('xl:grid-cols-6')
    expect(participantsList.children).toHaveLength(12)
    expect(participantsList.children[0].className).toContain('rounded-lg')
    expect(details.closest('tr').className).not.toContain('bg-cornsilk')
    const detailsRow = details.closest('tr')
    const reservationBody = row.closest('tbody')
    fireEvent.mouseEnter(row)
    expect(row.classList.contains('bg-gray-100')).toBe(true)
    expect(detailsRow.classList.contains('bg-gray-100')).toBe(true)
    fireEvent.mouseEnter(detailsRow)
    expect(row.classList.contains('bg-gray-100')).toBe(true)
    fireEvent.mouseLeave(reservationBody)
    expect(row.classList.contains('bg-gray-100')).toBe(false)
    expect(detailsRow.classList.contains('bg-gray-100')).toBe(false)
    expect(row.className).not.toContain('border-b')
    expect(details.closest('tr').className).not.toContain('border-t')
    expect(within(row).queryByRole('button', {
      name: 'Collapse details for reservation 21',
    })).toBeNull()
    expect(details.className).toContain('transition-[grid-template-rows,opacity]')
    expect(details.className).toContain('grid-rows-[1fr]')
    expect(within(details).getByText('Attendees').tagName).toBe('DT')
    const attendeeGroup = within(details).getByText('Attendees').parentElement
    expect(attendeeGroup.className).toContain('col-start-2')
    expect(attendeeGroup.className).toContain('row-start-1')
    expect(within(details).getByText('Department').parentElement.className).toContain('col-start-3')
    expect(within(details).getByText('Endorser').parentElement.className).toContain('col-start-4')
    expect(within(details).getByText('Equipment or gadgets').parentElement.className).toContain('col-start-5')
    expect(within(tableRegion).getByRole('columnheader', { name: 'Actions' }).className)
      .toContain('text-center')
    const collapseDetailsButton = within(details).getByRole('button', {
      name: 'Collapse details for reservation 21',
    })
    expect(collapseDetailsButton.getAttribute('aria-expanded')).toBe('true')
    expect(collapseDetailsButton.className).not.toContain('border')

    fireEvent.click(collapseDetailsButton)
    expect(screen.queryByRole('region', { name: 'Details for reservation 21' })).toBeNull()
    fireEvent.click(within(row).getByRole('button', {
      name: 'Expand details for reservation 21',
    }))
    details = await screen.findByRole('region', { name: 'Details for reservation 21' })

    const denyButton = within(row).getByRole('button', { name: 'Deny reservation 21' })
    const approveButton = within(row).getByRole('button', { name: 'Approve reservation 21' })
    const collapseButton = within(details).getByRole('button', {
      name: 'Collapse details for reservation 21',
    })
    expect(denyButton.compareDocumentPosition(approveButton) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(approveButton.compareDocumentPosition(collapseButton) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    const columnHeaders = within(tableRegion).getAllByRole('columnheader')
    const scheduleColumnIndex = columnHeaders.findIndex((header) => header.textContent === 'Schedule')
    const actionsColumnIndex = columnHeaders.findIndex((header) => header.textContent === 'Actions')
    expect(actionsColumnIndex).toBe(scheduleColumnIndex + 1)

    fireEvent.click(approveButton)
    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith(
        '/labs/reservations/21/review',
        { decision: 'approve' },
      )
    })
  })

  it('searches, filters, and selects visible reservations', async () => {
    api.get.mockImplementation((path) => Promise.resolve({
      data: path === '/labs/reservations/requests'
        ? [reservation, secondReservation]
        : [],
    }))

    render(
      <ToastProvider>
        <BorrowManagePage />
      </ToastProvider>,
    )

    const tableRegion = await screen.findByRole('region', {
      name: 'Lab reservation requests table',
    })
    const search = screen.getByRole('searchbox', { name: 'Search lab reservations' })
    fireEvent.change(search, { target: { value: 'Research activity' } })
    expect(within(tableRegion).getByText('D524')).toBeTruthy()
    expect(within(tableRegion).queryByText('D526')).toBeNull()

    fireEvent.change(search, { target: { value: '' } })
    fireEvent.click(screen.getByRole('button', { name: 'Filter reservations by Student' }))
    expect(within(tableRegion).getByText('D526')).toBeTruthy()
    expect(within(tableRegion).queryByText('D524')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Clear requester role filter' }))

    fireEvent.click(screen.getByRole('button', { name: /More filters/ }))
    fireEvent.click(screen.getByRole('combobox', {
      name: 'Filter reservations by activity type',
    }))
    fireEvent.click(screen.getByRole('option', { name: 'Research-related' }))
    expect(within(tableRegion).getByText('D524')).toBeTruthy()
    expect(within(tableRegion).queryByText('D526')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }))

    const selectAll = screen.getByRole('checkbox', {
      name: 'Select all visible lab reservations',
    })
    const firstRow = within(tableRegion).getByRole('row', { name: /D526/ })
    const firstCheckbox = within(firstRow).getByRole('checkbox', {
      name: 'Select reservation 21 for Juan Dela Cruz',
    })
    fireEvent.click(firstCheckbox)
    expect(selectAll.indeterminate).toBe(true)
    expect(screen.queryByRole('region', { name: 'Details for reservation 21' })).toBeNull()

    fireEvent.click(selectAll)
    expect(selectAll.checked).toBe(true)
    const selectionToolbar = screen.getByRole('toolbar', { name: 'Selected reservations' })
    expect(selectionToolbar.textContent).toContain('2 selected')
    expect(within(selectionToolbar).getByRole('button', {
      name: 'Deny 2 selected reservations',
    }).textContent).toBe('Deny (2)')
    fireEvent.click(within(selectionToolbar).getByRole('button', {
      name: 'Deny 2 selected reservations',
    }))
    const denyDialog = screen.getByRole('dialog', {
      name: 'Deny selected reservations?',
    })
    expect(api.post).not.toHaveBeenCalled()
    fireEvent.click(within(denyDialog).getByRole('button', { name: 'Cancel' }))

    fireEvent.click(within(selectionToolbar).getByRole('button', {
      name: 'Approve 2 selected reservations',
    }))
    const approveDialog = screen.getByRole('dialog', {
      name: 'Approve selected reservations?',
    })
    fireEvent.click(within(approveDialog).getByRole('button', {
      name: 'Approve selected',
    }))
    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith(
        '/labs/reservations/21/review',
        { decision: 'approve' },
      )
      expect(api.post).toHaveBeenCalledWith(
        '/labs/reservations/22/review',
        { decision: 'approve' },
      )
    })
    expect(await screen.findByText('2 selected lab reservations approved.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Clear selection' }))
    expect(screen.queryByRole('toolbar', { name: 'Selected reservations' })).toBeNull()
  })

  it('confirms bulk denials before submitting them', async () => {
    api.get.mockImplementation((path) => Promise.resolve({
      data: path === '/labs/reservations/requests'
        ? [reservation, secondReservation]
        : [],
    }))
    render(
      <ToastProvider>
        <BorrowManagePage />
      </ToastProvider>,
    )

    await screen.findByRole('region', { name: 'Lab reservation requests table' })
    fireEvent.click(screen.getByRole('checkbox', {
      name: 'Select all visible lab reservations',
    }))
    fireEvent.click(screen.getByRole('button', {
      name: 'Deny 2 selected reservations',
    }))

    const confirmation = screen.getByRole('dialog', {
      name: 'Deny selected reservations?',
    })
    fireEvent.click(within(confirmation).getByRole('button', {
      name: 'Deny selected',
    }))
    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith(
        '/labs/reservations/21/review',
        { decision: 'deny' },
      )
      expect(api.post).toHaveBeenCalledWith(
        '/labs/reservations/22/review',
        { decision: 'deny' },
      )
    })
  })

  it('shows failed reservation actions in the global error toast', async () => {
    api.post.mockRejectedValue({
      response: { data: { detail: 'The reservation could not be denied.' } },
    })
    render(
      <ToastProvider>
        <BorrowManagePage />
      </ToastProvider>,
    )

    const tableRegion = await screen.findByRole('region', {
      name: 'Lab reservation requests table',
    })
    const row = within(tableRegion).getByRole('row', { name: /D526/ })
    fireEvent.click(within(row).getByRole('button', {
      name: 'Deny reservation 21',
    }))

    expect((await screen.findByRole('alert')).textContent)
      .toContain('The reservation could not be denied.')
  })
})
