// @vitest-environment jsdom

import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PopupPresence } from './PopupPresence'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('PopupPresence', () => {
  it('keeps a closed popup mounted and hidden from assistive technology through its fade', () => {
    vi.useFakeTimers()
    const { rerender } = render(
      <PopupPresence show>
        <div role="dialog">Popup content</div>
      </PopupPresence>,
    )

    expect(screen.getByRole('dialog')).toBeTruthy()

    rerender(
      <PopupPresence show={false}>
        <div role="dialog">Popup content</div>
      </PopupPresence>,
    )

    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.querySelector('[data-popup-presence="exiting"]')).toBeTruthy()

    act(() => vi.advanceTimersByTime(219))
    expect(document.querySelector('[data-popup-presence="exiting"]')).toBeTruthy()

    act(() => vi.advanceTimersByTime(1))
    expect(document.querySelector('[data-popup-presence="exiting"]')).toBeNull()
  })
})
