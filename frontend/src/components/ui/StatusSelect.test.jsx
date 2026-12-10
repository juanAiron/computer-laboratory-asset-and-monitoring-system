// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { StatusSelect } from './StatusSelect'

afterEach(cleanup)

describe('StatusSelect', () => {
  it('renders caller-provided status dots and emits the chosen status', () => {
    const onValueChange = vi.fn()
    render(
      <StatusSelect
        value="active"
        onValueChange={onValueChange}
        options={[
          { value: 'active', label: 'Active' },
          { value: 'inactive', label: 'Inactive' },
        ]}
        statusDotClasses={{ active: 'bg-emerald-700', inactive: 'bg-gray-500' }}
        includeAll
        ariaLabel="Account status"
      />,
    )

    const trigger = screen.getByRole('button', { name: 'Account status' })
    expect(trigger.querySelector('.bg-emerald-700')).toBeTruthy()
    fireEvent.click(trigger)

    const listbox = screen.getByRole('listbox', { name: 'Account status' })
    expect(listbox.parentElement).toBe(document.body)
    const inactiveOption = within(listbox).getByRole('option', { name: 'Inactive' })
    expect(inactiveOption.querySelector('.bg-gray-500')).toBeTruthy()
    fireEvent.click(inactiveOption)

    expect(onValueChange).toHaveBeenCalledWith('inactive')
  })
})
