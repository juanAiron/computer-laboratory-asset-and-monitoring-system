// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { ToastProvider } from './ToastProvider'
import { toast } from './toast'

afterEach(() => {
  cleanup()
})

describe('ToastProvider', () => {
  it('shows dismissible success and failure notifications', async () => {
    render(
      <ToastProvider>
        <div>Page content</div>
      </ToastProvider>,
    )

    toast.success('Preferences saved.')
    expect((await screen.findByRole('status')).textContent).toContain('Success!')
    expect(screen.getByText('Preferences saved.')).toBeTruthy()

    toast.error('Unable to save preferences.')
    const errorToast = await screen.findByRole('alert')
    expect(errorToast.textContent).toContain('Unable to save preferences.')
    fireEvent.click(screen.getAllByRole('button', { name: 'Dismiss notification' })[1])
    expect(screen.queryByRole('alert')).toBeNull()
  })
})
