import { useEffect, useRef, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { DropdownSelect } from '../../components/ui/DropdownSelect'
import { INVENTORY_STATUS_OPTIONS } from './inventoryFormatters'

export function InventorySelect({
  onChange,
  ...selectProps
}) {
  return <DropdownSelect {...selectProps} onValueChange={onChange} />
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
  name,
  required = false,
  requiredMessage = 'Select a status before continuing.',
  disabled = false,
  className = '',
  wrapperClassName = '',
  menuAlign = 'left',
  ariaLabel = 'Inventory status',
}) {
  const [open, setOpen] = useState(false)
  const [isInvalid, setIsInvalid] = useState(false)
  const wrapperRef = useRef(null)
  const triggerRef = useRef(null)
  const options = includeAll
    ? [{ value: '', label: 'All' }, ...INVENTORY_STATUS_OPTIONS]
    : INVENTORY_STATUS_OPTIONS
  const selectedOption = options.find((option) => option.value === value) || options[0]
  const openOnInvalid = (event) => {
    event.preventDefault()
    setIsInvalid(true)
    setOpen(true)
    requestAnimationFrame(() => triggerRef.current?.focus())
  }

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
        {required && !includeAll && (
          <option value="">Select a status</option>
        )}
        {options.map((option) => (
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
          className={`absolute ${menuAlign === 'right' ? 'right-0' : 'left-0'} top-full z-50 mt-1 max-h-96 min-w-[10rem] overflow-y-auto rounded-xl border border-palm-leaf/40 bg-white p-2 shadow-lg`}
        >
          {options.map((option) => (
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
                    option.value === value ? 'bg-white' : STATUS_DOT_CLASSES[option.value]
                  }`}
                />
              )}
              <span>{option.label}</span>
            </button>
          ))}
        </div>
      )}
      {isInvalid && (
        <p role="alert" className="mt-1 text-xs font-medium text-red-700">
          {requiredMessage}
        </p>
      )}
    </div>
  )
}
