import { createPortal } from 'react-dom'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { PopupPresence } from './PopupPresence'

export function StatusSelect({
  value,
  onValueChange,
  options,
  statusDotClasses,
  includeAll = false,
  allLabel = 'All',
  name,
  required = false,
  requiredMessage = 'Select a status before continuing.',
  disabled = false,
  className = '',
  wrapperClassName = '',
  menuAlign = 'left',
  ariaLabel = 'Status',
}) {
  const [open, setOpen] = useState(false)
  const [isInvalid, setIsInvalid] = useState(false)
  const [menuPosition, setMenuPosition] = useState(null)
  const wrapperRef = useRef(null)
  const menuRef = useRef(null)
  const lastMenuPositionRef = useRef(null)
  const triggerRef = useRef(null)
  const allOption = { value: '', label: allLabel }
  const selectOptions = includeAll ? [allOption, ...options] : options
  const selectedOption = selectOptions.find((option) => option.value === value) || selectOptions[0]
  const renderedMenuPosition = menuPosition ?? lastMenuPositionRef.current
  const openOnInvalid = (event) => {
    event.preventDefault()
    setIsInvalid(true)
    setOpen(true)
    requestAnimationFrame(() => triggerRef.current?.focus())
  }

  useEffect(() => {
    if (!open) return undefined

    const closeOnOutsideClick = (event) => {
      if (
        !wrapperRef.current?.contains(event.target)
        && !menuRef.current?.contains(event.target)
      ) {
        setOpen(false)
      }
    }
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setOpen(false)
    }

    document.addEventListener('mousedown', closeOnOutsideClick)
    window.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('mousedown', closeOnOutsideClick)
      window.removeEventListener('keydown', closeOnEscape)
    }
  }, [open])

  useLayoutEffect(() => {
    if (!open) {
      setMenuPosition(null)
      return undefined
    }

    const updateMenuPosition = () => {
      const trigger = triggerRef.current
      if (!trigger) return

      const rect = trigger.getBoundingClientRect()
      const viewportPadding = 8
      const gap = 4
      const maxMenuHeight = 384
      const spaceBelow = Math.max(
        0,
        window.innerHeight - rect.bottom - viewportPadding - gap,
      )
      const spaceAbove = Math.max(0, rect.top - viewportPadding - gap)
      const placeAbove = spaceBelow < maxMenuHeight && spaceAbove > spaceBelow
      const availableHeight = placeAbove ? spaceAbove : spaceBelow
      const maxWidth = window.innerWidth - viewportPadding * 2
      const width = Math.min(Math.max(rect.width, 160), maxWidth)
      const preferredLeft = menuAlign === 'right' ? rect.right - width : rect.left
      const left = Math.max(
        viewportPadding,
        Math.min(preferredLeft, window.innerWidth - width - viewportPadding),
      )
      const nextPosition = {
        left,
        width,
        maxHeight: Math.min(maxMenuHeight, availableHeight),
        top: placeAbove ? undefined : rect.bottom + gap,
        bottom: placeAbove ? window.innerHeight - rect.top + gap : undefined,
      }

      lastMenuPositionRef.current = nextPosition
      setMenuPosition(nextPosition)
    }
    const handleScroll = (event) => {
      if (menuRef.current?.contains(event.target)) return
      updateMenuPosition()
    }

    updateMenuPosition()
    window.addEventListener('resize', updateMenuPosition)
    document.addEventListener('scroll', handleScroll, true)
    return () => {
      window.removeEventListener('resize', updateMenuPosition)
      document.removeEventListener('scroll', handleScroll, true)
    }
  }, [open, menuAlign])

  const dotClass = (status) => statusDotClasses[status] || ''

  return (
    <div ref={wrapperRef} className={`relative ${wrapperClassName}`}>
      <select
        className="theme-dropdown-native"
        name={name}
        value={value ?? ''}
        required={required}
        disabled={disabled}
        title={required ? requiredMessage : undefined}
        aria-hidden="true"
        tabIndex={-1}
        onChange={() => {}}
        onInvalid={openOnInvalid}
      >
        {required && !includeAll && <option value="">Select a status</option>}
        {selectOptions.map((option) => (
          <option key={option.value || 'all'} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <button
        ref={triggerRef}
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-required={required || undefined}
        aria-invalid={isInvalid || undefined}
        disabled={disabled}
        onClick={() => setOpen((current) => !current)}
        className={`theme-dropdown-trigger ${className}`}
      >
        <span className="flex min-w-0 flex-1 items-center gap-2">
          {selectedOption.value && (
            <span
              aria-hidden="true"
              className={`h-2.5 w-2.5 shrink-0 rounded-full ${dotClass(selectedOption.value)}`}
            />
          )}
          <span className="truncate">{selectedOption.label}</span>
        </span>
        <ChevronDown
          aria-hidden="true"
          className="h-4 w-4 shrink-0 text-hunter-green"
        />
      </button>
      {typeof document !== 'undefined' && renderedMenuPosition && createPortal(
        <PopupPresence show={open && Boolean(menuPosition)} duration={160}>
          <div
            ref={menuRef}
            role="listbox"
            aria-label={ariaLabel}
            style={{
              position: 'fixed',
              left: renderedMenuPosition.left,
              top: renderedMenuPosition.top,
              bottom: renderedMenuPosition.bottom,
              width: renderedMenuPosition.width,
              maxHeight: renderedMenuPosition.maxHeight,
            }}
            className="z-[120] overflow-y-auto rounded-xl border border-palm-leaf/40 bg-white p-2 shadow-lg"
          >
            {selectOptions.map((option) => (
              <button
                key={option.value || 'all'}
                type="button"
                role="option"
                aria-selected={option.value === value}
                onClick={() => {
                  onValueChange(option.value)
                  setIsInvalid(false)
                  setOpen(false)
                }}
                className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm transition-colors ${
                  option.value === value
                    ? 'bg-fern font-semibold text-white'
                    : 'text-evergreen hover:bg-lime-cream'
                }`}
              >
                {option.value && (
                  <span
                    aria-hidden="true"
                    className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                      option.value === value ? 'bg-white' : dotClass(option.value)
                    }`}
                  />
                )}
                <span>{option.label}</span>
              </button>
            ))}
          </div>
        </PopupPresence>,
        document.body,
      )}
      {isInvalid && (
        <p role="alert" className="mt-1 text-xs font-medium text-red-700">
          {requiredMessage}
        </p>
      )}
    </div>
  )
}
