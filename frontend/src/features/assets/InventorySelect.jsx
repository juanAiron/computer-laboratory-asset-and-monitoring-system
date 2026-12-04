import { useEffect, useRef, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { INVENTORY_STATUS_OPTIONS } from './inventoryFormatters'

export function InventorySelect({
  className = '',
  wrapperClassName = '',
  children,
  ...selectProps
}) {
  return (
    <div className={`relative ${wrapperClassName}`}>
      <select {...selectProps} className={`${className} appearance-none pr-10`}>
        {children}
      </select>
      <ChevronDown
        aria-hidden="true"
        className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-hunter-green"
      />
    </div>
  )
}

const STATUS_DOT_CLASSES = {
  available: 'bg-emerald-700',
  deployed: 'bg-orange-500',
  unavailable: 'bg-red-600',
}

export function InventoryStatusSelect({
  value,
  onValueChange,
  includeAll = false,
  className = '',
  wrapperClassName = '',
  menuAlign = 'left',
  ariaLabel = 'Inventory status',
}) {
  const [open, setOpen] = useState(false)
  const wrapperRef = useRef(null)
  const options = includeAll
    ? [{ value: '', label: 'All' }, ...INVENTORY_STATUS_OPTIONS]
    : INVENTORY_STATUS_OPTIONS
  const selectedOption = options.find((option) => option.value === value) || options[0]

  useEffect(() => {
    if (!open) return undefined

    const closeOnOutsideClick = (event) => {
      if (!wrapperRef.current?.contains(event.target)) setOpen(false)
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

  return (
    <div ref={wrapperRef} className={`relative ${wrapperClassName}`}>
      <button
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        className={`flex items-center justify-between gap-3 text-left ${className}`}
      >
        <span className="flex min-w-0 items-center gap-2">
          {selectedOption.value && (
            <span
              aria-hidden="true"
              className={`h-2.5 w-2.5 shrink-0 rounded-full ${STATUS_DOT_CLASSES[selectedOption.value]}`}
            />
          )}
          <span className="truncate">{selectedOption.label}</span>
        </span>
        <ChevronDown
          aria-hidden="true"
          className="h-4 w-4 shrink-0 text-hunter-green"
        />
      </button>
      {open && (
        <div
          role="listbox"
          aria-label={ariaLabel}
          className={`absolute ${menuAlign === 'right' ? 'right-0' : 'left-0'} top-full z-50 mt-1 min-w-[10rem] overflow-hidden rounded-lg border border-palm-leaf/40 bg-white py-1 shadow-lg`}
        >
          {options.map((option) => (
            <button
              key={option.value || 'all'}
              type="button"
              role="option"
              aria-selected={option.value === value}
              onClick={() => {
                onValueChange(option.value)
                setOpen(false)
              }}
              className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-evergreen hover:bg-cornsilk/70"
            >
              {option.value && (
                <span
                  aria-hidden="true"
                  className={`h-2.5 w-2.5 shrink-0 rounded-full ${STATUS_DOT_CLASSES[option.value]}`}
                />
              )}
              <span>{option.label}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
