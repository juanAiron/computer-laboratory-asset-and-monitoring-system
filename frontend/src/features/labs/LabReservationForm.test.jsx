// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { LabReservationForm } from './LabReservationForm'

const authState = vi.hoisted(() => ({
  user: {
    role: 'student',
    id_number: '1234567',
    full_name: 'Student One',
    course_year: 'BSIT 2',
    department: 'IT',
  },
}))

vi.mock('../../hooks/useAuth', () => ({
  useAuth: () => ({ user: authState.user }),
}))

vi.mock('../../api/client', () => ({
  default: { post: vi.fn() },
}))

afterEach(cleanup)

beforeEach(() => {
  authState.user = {
    role: 'student',
    id_number: '1234567',
    full_name: 'Student One',
    course_year: 'BSIT 2',
    department: 'IT',
  }
})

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

describe('LabReservationForm reservation days', () => {
  it('allows students to select exactly one reservation day', () => {
    render(<LabReservationForm labs={[]} onCreated={vi.fn()} />)

    const monday = screen.getByRole('button', { name: 'Monday' })
    const tuesday = screen.getByRole('button', { name: 'Tuesday' })
    expect(monday.getAttribute('aria-pressed')).toBe('true')

    fireEvent.click(tuesday)
    expect(monday.getAttribute('aria-pressed')).toBe('false')
    expect(tuesday.getAttribute('aria-pressed')).toBe('true')

    fireEvent.click(tuesday)
    expect(tuesday.getAttribute('aria-pressed')).toBe('true')
  })

  it('limits instructors to three reservation days', () => {
    authState.user = {
      role: 'instructor',
      full_name: 'Instructor One',
      course_year: 'BSIT',
      department: 'IT',
    }
    render(<LabReservationForm labs={[]} onCreated={vi.fn()} />)

    fireEvent.click(screen.getByRole('button', { name: 'Tuesday' }))
    fireEvent.click(screen.getByRole('button', { name: 'Wednesday' }))
    fireEvent.click(screen.getByRole('button', { name: 'Thursday' }))

    expect(
      screen.getAllByRole('button', { pressed: true }),
    ).toHaveLength(3)
    expect(
      screen.getByRole('button', { name: 'Thursday' }).getAttribute('aria-pressed'),
    ).toBe('false')
    expect(screen.getByRole('alert').textContent).toContain(
      'Instructors can select up to 3 days.',
    )
  })
})
