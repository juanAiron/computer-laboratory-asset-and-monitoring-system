import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Clock3 } from "lucide-react";
import { PopupPresence } from "./PopupPresence";

function getMinutes(time) {
  const [hours, minutes] = time.slice(0, 5).split(":").map(Number);
  return hours * 60 + minutes;
}

function formatTime(minutes) {
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  const displayHours = hours % 12 || 12;
  const period = hours < 12 ? "AM" : "PM";
  return `${displayHours}:${String(remainder).padStart(2, "0")} ${period}`;
}

export function TimePicker({
  id,
  label,
  value,
  onChange,
  minTime = "00:00",
  maxTime = "23:30",
  stepMinutes = 30,
  required = false,
  requiredMessage = "Choose a time before continuing.",
  disabled = false,
  wrapperClassName = "mt-1",
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [validationMessage, setValidationMessage] = useState("");
  const [menuPosition, setMenuPosition] = useState(null);
  const containerRef = useRef(null);
  const menuRef = useRef(null);
  const lastMenuPositionRef = useRef(null);
  const triggerRef = useRef(null);
  const selectedOptionRef = useRef(null);
  const minMinutes = getMinutes(minTime);
  const maxMinutes = getMinutes(maxTime);
  const formattedValue = value ? formatTime(getMinutes(value)) : "Select time";
  const renderedMenuPosition = menuPosition ?? lastMenuPositionRef.current;
  const options = Array.from(
    { length: Math.floor((maxMinutes - minMinutes) / stepMinutes) + 1 },
    (_, index) => {
      const minutes = minMinutes + index * stepMinutes;
      const hours = Math.floor(minutes / 60);
      return {
        value: `${String(hours).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`,
        label: formatTime(minutes),
      };
    },
  );
  const maxTimeValue = `${String(Math.floor(maxMinutes / 60)).padStart(2, "0")}:${String(maxMinutes % 60).padStart(2, "0")}`;
  if (
    maxMinutes >= minMinutes &&
    options[options.length - 1]?.value !== maxTimeValue
  ) {
    options.push({ value: maxTimeValue, label: formatTime(maxMinutes) });
  }

  useEffect(() => {
    if (!isOpen) return undefined;
    const handlePointerDown = (event) => {
      if (
        !containerRef.current?.contains(event.target) &&
        !menuRef.current?.contains(event.target)
      ) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, [isOpen]);

  useLayoutEffect(() => {
    if (!isOpen) {
      setMenuPosition(null);
      return undefined;
    }

    const updateMenuPosition = () => {
      const trigger = triggerRef.current;
      if (!trigger) return;

      const rect = trigger.getBoundingClientRect();
      const viewportPadding = 8;
      const gap = 4;
      const maxMenuHeight = 384;
      const spaceBelow = Math.max(
        0,
        window.innerHeight - rect.bottom - viewportPadding - gap,
      );
      const spaceAbove = Math.max(0, rect.top - viewportPadding - gap);
      const placeAbove = spaceBelow < maxMenuHeight && spaceAbove > spaceBelow;
      const availableHeight = placeAbove ? spaceAbove : spaceBelow;
      const width = Math.min(
        rect.width,
        window.innerWidth - viewportPadding * 2,
      );
      const left = Math.max(
        viewportPadding,
        Math.min(rect.left, window.innerWidth - width - viewportPadding),
      );

      const nextPosition = {
        left,
        width,
        maxHeight: Math.min(maxMenuHeight, availableHeight),
        top: placeAbove ? undefined : rect.bottom + gap,
        bottom: placeAbove
          ? window.innerHeight - rect.top + gap
          : undefined,
      };
      lastMenuPositionRef.current = nextPosition;
      setMenuPosition(nextPosition);
    };
    const handleScroll = (event) => {
      if (menuRef.current?.contains(event.target)) return;
      updateMenuPosition();
    };

    updateMenuPosition();
    window.addEventListener("resize", updateMenuPosition);
    document.addEventListener("scroll", handleScroll, true);
    return () => {
      window.removeEventListener("resize", updateMenuPosition);
      document.removeEventListener("scroll", handleScroll, true);
    };
  }, [isOpen]);

  useLayoutEffect(() => {
    if (!isOpen || !menuPosition) return;
    selectedOptionRef.current?.scrollIntoView?.({ block: "nearest" });
  }, [isOpen, menuPosition, value]);

  const handleKeyDown = (event) => {
    if (event.key === "Escape" && isOpen) {
      event.stopPropagation();
      setIsOpen(false);
      triggerRef.current?.focus();
    }
  };
  const openOnInvalid = (event) => {
    event.preventDefault();
    setValidationMessage(
      event.currentTarget.validity.valueMissing
        ? requiredMessage
        : event.currentTarget.validity.rangeUnderflow
          ? `Choose a time on or after ${formatTime(minMinutes)}.`
          : event.currentTarget.validity.rangeOverflow
            ? `Choose a time on or before ${formatTime(maxMinutes)}.`
            : `Choose a time in ${stepMinutes}-minute increments.`,
    );
    setIsOpen(true);
    requestAnimationFrame(() => triggerRef.current?.focus());
  };

  return (
    <div
      ref={containerRef}
      className={`relative ${wrapperClassName}`}
      onKeyDown={handleKeyDown}
    >
      <input
        className="theme-date-native"
        type="time"
        value={value}
        min={minTime}
        max={maxTime}
        step={stepMinutes * 60}
        required={required}
        disabled={disabled}
        aria-hidden="true"
        tabIndex={-1}
        title={required ? requiredMessage : undefined}
        onChange={() => {}}
        onInvalid={openOnInvalid}
      />
      <button
        ref={triggerRef}
        type="button"
        aria-label={value ? `${label}: ${formattedValue}` : label}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={`${id}-options`}
        aria-required={required || undefined}
        aria-invalid={Boolean(validationMessage) || undefined}
        disabled={disabled}
        onClick={() => setIsOpen((open) => !open)}
        className="theme-dropdown-trigger w-full whitespace-nowrap"
      >
        {formattedValue}
        <Clock3 className="h-4 w-4 text-hunter-green" aria-hidden="true" />
      </button>
      {typeof document !== "undefined" && createPortal(
        <PopupPresence show={isOpen && Boolean(menuPosition)} duration={160}>
          {renderedMenuPosition && (
            <div
              ref={menuRef}
              id={`${id}-options`}
              role="listbox"
              aria-label={`${label} options`}
              onKeyDown={handleKeyDown}
              style={{
                position: "fixed",
                left: renderedMenuPosition.left,
                top: renderedMenuPosition.top,
                bottom: renderedMenuPosition.bottom,
                width: renderedMenuPosition.width,
                maxHeight: renderedMenuPosition.maxHeight,
              }}
              className="z-[120] overflow-y-auto rounded-xl border border-palm-leaf/40 bg-white p-2 shadow-xl"
            >
            <div className="grid grid-cols-1 gap-1">
              {options.map((option) => {
                const selected = value === option.value;
                return (
                  <button
                    key={option.value}
                    ref={selected ? selectedOptionRef : null}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    onClick={() => {
                      onChange(option.value);
                      setValidationMessage("");
                      setIsOpen(false);
                      triggerRef.current?.focus();
                    }}
                    className={`rounded-lg px-2 py-2 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fern ${
                      selected
                        ? "bg-fern font-semibold text-white"
                        : "text-evergreen hover:bg-lime-cream"
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
            </div>
          )}
        </PopupPresence>,
        document.body,
      )}
      {validationMessage && (
        <p role="alert" className="mt-1 text-xs font-medium text-red-700">
          {validationMessage}
        </p>
      )}
    </div>
  );
}
