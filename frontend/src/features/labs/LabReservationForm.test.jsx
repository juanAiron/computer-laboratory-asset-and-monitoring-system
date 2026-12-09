// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { LabReservationForm } from './LabReservationForm'

vi.mock('../../hooks/useAuth', () => ({
  useAuth: () => ({
    user: {
      role: 'student',
      id_number: '1234567',
      full_name: 'Student One',
      course_year: 'BSIT 2',
      department: 'IT',
    },
  }),
}))

vi.mock('../../api/client', () => ({
  default: { post: vi.fn() },
}))

afterEach(cleanup)

describe('LabReservationForm participants', () => {
  it('opens participant entry in a dialog and adds rows there', () => {
    render(<LabReservationForm labs={[]} onCreated={vi.fn()} />)

    expect(screen.queryByLabelText('ID Number')).toBeNull()
    expect(screen.getByText('Student One').textContent).toBe('Student One')
    expect(screen.queryByText(/participant added/i)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Manage participants' }))

    const dialog = screen.getByRole('dialog', { name: 'Participants' })
    expect(within(dialog).getByLabelText('ID Number').value).toBe('1234567')
    expect(within(dialog).getByLabelText('Name').value).toBe('Student One')

    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Add Participant' }),
    )

    expect(within(dialog).getAllByLabelText('ID Number')).toHaveLength(2)
    expect(screen.getByText('Student One').textContent).toBe('Student One')
  })
})
