// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { InventoryStatusSelect } from './InventorySelect'

afterEach(cleanup)

describe('InventoryStatusSelect', () => {
  it('participates in required native validation', () => {
    const { container } = render(
      <InventoryStatusSelect
        value=""
        required
        onValueChange={vi.fn()}
        ariaLabel="Inventory status"
      />,
    )

    fireEvent.invalid(container.querySelector('select'))

    expect(screen.getByRole('alert').textContent).toBe(
      'Select a status before continuing.',
    )
    expect(
      screen.getByRole('button', { name: 'Inventory status' }).getAttribute('aria-invalid'),
    ).toBe('true')
  })
})
