import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { PopupPresence } from "./PopupPresence";

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
const CALENDAR_WIDTH = 336;
const CALENDAR_HEIGHT = 416;

function parseDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || "")) return null;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year &&
    date.getMonth() === month - 1 &&
    date.getDate() === day
    ? date
    : null;
}

function toDateValue(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function getMonthStart(date) {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

function getMonthKey(date) {
  return date.getFullYear() * 12 + date.getMonth();
}

function formatMonth(date) {
  return new Intl.DateTimeFormat("en-US", {
    month: "long",
    year: "numeric",
  }).format(date);
}

function formatLongDate(date) {
  return new Intl.DateTimeFormat("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

function formatInputDate(date) {
  return `${String(date.getMonth() + 1).padStart(2, "0")}/${String(date.getDate()).padStart(2, "0")}/${date.getFullYear()}`;
}

export function DatePicker({
  id,
  label = "Date",
  value,
  onValueChange,
  minDate,
  maxDate,
  allowedWeekdays,
  required = false,
  requiredMessage = "Choose a date before continuing.",
  disabled = false,
  name,
  className = "",
  wrapperClassName = "",
  "aria-label": ariaLabel,
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [validationMessage, setValidationMessage] = useState("");
  const [visibleMonth, setVisibleMonth] = useState(() =>
    getMonthStart(parseDate(value) || new Date()),
  );
  const [menuPosition, setMenuPosition] = useState(null);
  const containerRef = useRef(null);
  const triggerRef = useRef(null);
  const menuRef = useRef(null);
  const lastMenuPositionRef = useRef(null);
  const generatedId = useId();
  const calendarId = `${id || generatedId}-calendar`;
  const selectedDate = parseDate(value);
  const renderedMenuPosition = menuPosition ?? lastMenuPositionRef.current;
  const minimumDate = parseDate(minDate);
  const maximumDate = parseDate(maxDate);
  const allowedWeekdaySet = allowedWeekdays
    ? new Set(allowedWeekdays)
    : null;
  const today = toDateValue(new Date());
  const todayDate = parseDate(today);
  const calendarStart = new Date(
    visibleMonth.getFullYear(),
    visibleMonth.getMonth(),
    1 - new Date(visibleMonth.getFullYear(), visibleMonth.getMonth(), 1).getDay(),
  );
  const calendarDays = Array.from(
    { length: 42 },
    (_, index) =>
      new Date(
        calendarStart.getFullYear(),
        calendarStart.getMonth(),
        calendarStart.getDate() + index,
      ),
  );
  const minMonthKey = minimumDate ? getMonthKey(minimumDate) : null;
  const maxMonthKey = maximumDate ? getMonthKey(maximumDate) : null;
  const visibleMonthKey = getMonthKey(visibleMonth);
  const canGoPrevious =
    minMonthKey === null || visibleMonthKey > minMonthKey;
  const canGoNext = maxMonthKey === null || visibleMonthKey < maxMonthKey;
  const canSelectToday =
    (!minimumDate || today >= toDateValue(minimumDate)) &&
    (!maximumDate || today <= toDateValue(maximumDate)) &&
    (!allowedWeekdaySet || allowedWeekdaySet.has(todayDate.getDay()));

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
      const width = Math.min(
        CALENDAR_WIDTH,
        window.innerWidth - viewportPadding * 2,
      );
      const spaceBelow = Math.max(
        0,
        window.innerHeight - rect.bottom - viewportPadding - gap,
      );
      const spaceAbove = Math.max(0, rect.top - viewportPadding - gap);
      const placeAbove =
        spaceBelow < CALENDAR_HEIGHT && spaceAbove > spaceBelow;
      const left = Math.max(
        viewportPadding,
        Math.min(
          rect.left,
          window.innerWidth - width - viewportPadding,
        ),
      );

      const nextPosition = {
        left,
        width,
        maxHeight: Math.min(
          CALENDAR_HEIGHT,
          placeAbove ? spaceAbove : spaceBelow,
        ),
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

  const openCalendar = () => {
    setVisibleMonth(getMonthStart(selectedDate || new Date()));
    setIsOpen(true);
  };

  const closeCalendar = () => {
    setIsOpen(false);
    triggerRef.current?.focus();
  };

  const selectDate = (date) => {
    onValueChange(toDateValue(date));
    setValidationMessage("");
    closeCalendar();
  };

  const openOnInvalid = (event) => {
    event.preventDefault();
    setValidationMessage(
      event.currentTarget.validity.valueMissing
        ? requiredMessage
        : minimumDate && event.currentTarget.validity.rangeUnderflow
          ? `Choose a date on or after ${formatLongDate(minimumDate)}.`
          : maximumDate && event.currentTarget.validity.rangeOverflow
            ? `Choose a date on or before ${formatLongDate(maximumDate)}.`
            : "Choose a valid date.",
    );
    openCalendar();
    requestAnimationFrame(() => triggerRef.current?.focus());
  };

  const handleKeyDown = (event) => {
    if (event.key === "Escape" && isOpen) {
      event.stopPropagation();
      closeCalendar();
    }
  };

  return (
    <div
      ref={containerRef}
      className={`relative ${wrapperClassName}`}
      onKeyDown={handleKeyDown}
    >
      <input
        className="theme-date-native"
        type="date"
        name={name}
        value={value}
        min={minDate}
        max={maxDate}
        required={required}
        disabled={disabled}
        title={required ? requiredMessage : undefined}
        aria-hidden="true"
        tabIndex={-1}
        onChange={() => {}}
        onInvalid={openOnInvalid}
      />
      <button
        ref={triggerRef}
        id={id}
        type="button"
        aria-label={ariaLabel || `${label}${selectedDate ? `: ${formatLongDate(selectedDate)}` : ""}`}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        aria-controls={calendarId}
        aria-required={required || undefined}
        aria-invalid={Boolean(validationMessage) || undefined}
        disabled={disabled}
        onClick={() => {
          setValidationMessage("");
          isOpen ? setIsOpen(false) : openCalendar();
        }}
        className={`theme-dropdown-trigger w-full ${className}`}
      >
        <span className="min-w-0 flex-1 truncate text-left">
          {selectedDate ? formatInputDate(selectedDate) : "mm/dd/yyyy"}
        </span>
        <CalendarDays
          className="h-4 w-4 shrink-0 text-hunter-green"
          aria-hidden="true"
        />
      </button>
      {typeof document !== "undefined" && createPortal(
        <PopupPresence show={isOpen && Boolean(menuPosition)}>
          {renderedMenuPosition && (
            <div
              ref={menuRef}
              id={calendarId}
              role="dialog"
              aria-label={`${label} calendar`}
              style={{
                position: "fixed",
                left: renderedMenuPosition.left,
                top: renderedMenuPosition.top,
                bottom: renderedMenuPosition.bottom,
                width: renderedMenuPosition.width,
                maxHeight: renderedMenuPosition.maxHeight,
              }}
              className="theme-date-menu z-[120] overflow-y-auto rounded-xl border border-palm-leaf/40 bg-white p-3 shadow-xl"
            >
            <div className="mb-3 flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-evergreen">
                {formatMonth(visibleMonth)}
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label="Previous month"
                  disabled={!canGoPrevious}
                  onClick={() =>
                    setVisibleMonth(
                      (month) =>
                        new Date(month.getFullYear(), month.getMonth() - 1, 1),
                    )
                  }
                  className="rounded-md p-1.5 text-hunter-green hover:bg-lime-cream disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ChevronLeft className="h-5 w-5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label="Next month"
                  disabled={!canGoNext}
                  onClick={() =>
                    setVisibleMonth(
                      (month) =>
                        new Date(month.getFullYear(), month.getMonth() + 1, 1),
                    )
                  }
                  className="rounded-md p-1.5 text-hunter-green hover:bg-lime-cream disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ChevronRight className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
            </div>
            <div role="grid" aria-label={formatMonth(visibleMonth)}>
              <div role="row" className="mb-1 grid grid-cols-7">
                {WEEKDAYS.map((day) => (
                  <span
                    key={day}
                    role="columnheader"
                    className="py-1 text-center text-xs font-medium text-hunter-green"
                  >
                    {day}
                  </span>
                ))}
              </div>
              {Array.from({ length: 6 }, (_, weekIndex) => (
                <div
                  key={weekIndex}
                  role="row"
                  className="grid grid-cols-7 gap-y-1"
                >
                  {calendarDays
                    .slice(weekIndex * 7, weekIndex * 7 + 7)
                    .map((date) => {
                      const dateValue = toDateValue(date);
                      const selected = dateValue === value;
                      const isToday = dateValue === today;
                      const inCurrentMonth =
                        date.getMonth() === visibleMonth.getMonth();
                      const outOfRange =
                        (minimumDate && dateValue < toDateValue(minimumDate)) ||
                        (maximumDate && dateValue > toDateValue(maximumDate));
                      const weekdayNotAllowed =
                        allowedWeekdaySet &&
                        !allowedWeekdaySet.has(date.getDay());
                      return (
                        <div
                          key={dateValue}
                          role="gridcell"
                          className="flex items-center justify-center"
                        >
                          <button
                            type="button"
                            aria-label={formatLongDate(date)}
                            aria-pressed={selected}
                            aria-current={isToday ? "date" : undefined}
                            disabled={Boolean(outOfRange || weekdayNotAllowed)}
                            onClick={() => selectDate(date)}
                            className={`flex h-9 w-9 items-center justify-center rounded-lg text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-30 ${
                              selected
                                ? "bg-fern font-semibold text-white"
                                : isToday
                                  ? "font-semibold text-hunter-green ring-1 ring-fern"
                                  : inCurrentMonth
                                    ? "text-evergreen hover:bg-lime-cream"
                                    : "text-hunter-green/50 hover:bg-lime-cream"
                            }`}
                          >
                            {date.getDate()}
                          </button>
                        </div>
                      );
                    })}
                </div>
              ))}
            </div>
            <div className="mt-3 flex items-center justify-between border-t border-palm-leaf/20 pt-2">
              <button
                type="button"
                disabled={!value}
                onClick={() => {
                  onValueChange("");
                  setValidationMessage("");
                  closeCalendar();
                }}
                className="rounded-md px-2 py-1 text-sm font-medium text-hunter-green hover:bg-lime-cream disabled:opacity-40"
              >
                Clear
              </button>
              <button
                type="button"
                disabled={!canSelectToday}
                onClick={() => selectDate(todayDate)}
                className="rounded-md px-2 py-1 text-sm font-medium text-hunter-green hover:bg-lime-cream disabled:opacity-40"
              >
                Today
              </button>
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
