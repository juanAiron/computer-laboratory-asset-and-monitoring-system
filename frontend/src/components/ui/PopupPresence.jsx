import { cloneElement, isValidElement, useEffect, useRef, useState } from 'react'

export function PopupPresence({ show, children, duration = 220 }) {
  const [present, setPresent] = useState(show)
  const [exiting, setExiting] = useState(false)
  const lastChild = useRef(null)

  if (show && isValidElement(children)) lastChild.current = children
  if (show && !present) setPresent(true)

  useEffect(() => {
    if (show) {
      setExiting(false)
      return undefined
    }

    if (!present) return undefined

    const prefersReducedMotion = window.matchMedia
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false
    if (prefersReducedMotion || duration <= 0) {
      setPresent(false)
      setExiting(false)
      return undefined
    }

    setExiting(true)
    const timeout = window.setTimeout(() => {
      setPresent(false)
      setExiting(false)
    }, duration)
    return () => window.clearTimeout(timeout)
  }, [duration, present, show])

  if (!present) return null

  const isExiting = exiting && !show
  const child = show && isValidElement(children) ? children : lastChild.current
  if (!child) return null

  if (typeof child.type === 'string') {
    return cloneElement(child, {
      'data-popup-presence': isExiting ? 'exiting' : undefined,
      'aria-hidden': isExiting ? true : child.props['aria-hidden'],
    })
  }

  return cloneElement(child, { popupPresence: isExiting })
}
