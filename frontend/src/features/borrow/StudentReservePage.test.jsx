// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { StudentReservePage } from './StudentReservePage'

const { getMock } = vi.hoisted(() => ({ getMock: vi.fn() }))

vi.mock('../../api/client', () => ({
  default: { get: getMock, post: vi.fn() },
}))

vi.mock('../sessions/ClassSessionsPage', () => ({
  ClassSessionsPage: () => null,
}))

vi.mock('../labs/LabReservationForm', () => ({
  LabReservationForm: () => <div>Reservation form mock</div>,
}))

afterEach(() => {
  cleanup()
  getMock.mockReset()
})

const pendingReservation = (id) => ({
  id,
  lab_code: 'LAB-1',
  lab_name: 'Computer Lab',
  course_name: 'BSIT 2',
  activity_type: 'Research-related',
  status: 'pending',
  start_at: '2027-01-01T10:00:00Z',
  end_at: '2027-01-01T11:00:00Z',
  attendee_count: 1,
  department: 'IT/CS',
  endorser_name: 'Faculty Adviser',
  purpose: 'Student research',
  equipment_brought: 'None',
  participants: [],
})

function renderWithReservations(reservations) {
  getMock.mockImplementation((path) =>
    Promise.resolve({
      data: path === '/labs' ? [] : reservations,
    }),
  )
  render(<StudentReservePage />)
}

async function waitForReservationCheck() {
  const addButton = screen.getByRole('button', { name: 'Add Reservation' })
  await waitFor(() => expect(addButton.disabled).toBe(false))
  return addButton
}

describe('StudentReservePage reservation reminder', () => {
  it('shows the reminder only when the student has no pending reservations', async () => {
    renderWithReservations([])

    fireEvent.click(await waitForReservationCheck())

    expect(
      await screen.findByRole('dialog', { name: 'Reservation reminder' }),
    ).toBeTruthy()
  })

  it('opens the reservation form directly when one reservation is pending', async () => {
    renderWithReservations([pendingReservation(1)])

    fireEvent.click(await waitForReservationCheck())

    expect(
      await screen.findByRole('dialog', { name: 'Reservation Details' }),
    ).toBeTruthy()
    expect(
      screen.queryByRole('dialog', { name: 'Reservation reminder' }),
    ).toBeNull()
  })

  it('blocks the form without a popup when the pending reservation limit is reached', async () => {
    renderWithReservations([pendingReservation(1), pendingReservation(2)])

    fireEvent.click(await waitForReservationCheck())

    expect(screen.getByRole('alert').textContent).toContain(
      '2 pending reservations',
    )
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})
