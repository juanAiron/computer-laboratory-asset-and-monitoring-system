import {
  Children,
  isValidElement,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { ChevronDown } from "lucide-react";
import { PopupPresence } from "./PopupPresence";

function getOptions(children) {
  return Children.toArray(children)
    .filter((child) => isValidElement(child) && child.type === "option")
    .map((option) => ({
      value: String(option.props.value ?? option.props.children ?? ""),
      label: option.props.children,
      description: option.props["data-description"],
      disabled: Boolean(option.props.disabled),
    }));
}

export function DropdownSelect({
  children,
  value,
  onValueChange,
  className = "",
  wrapperClassName = "",
  name,
  id,
  disabled = false,
  required = false,
  requiredMessage = "Select an option before continuing.",
  fullWidth = true,
  menuMinWidth = 0,
  "aria-label": ariaLabel,
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [isInvalid, setIsInvalid] = useState(false);
  const [menuPosition, setMenuPosition] = useState(null);
  const containerRef = useRef(null);
  const menuRef = useRef(null);
  const lastMenuPositionRef = useRef(null);
  const triggerRef = useRef(null);
  const selectedOptionRef = useRef(null);
  const generatedId = useId();
  const options = getOptions(children);
  const selectedValue = String(value ?? "");
  const selectedOption = options.find((option) => option.value === selectedValue);
  const listboxId = `${id || generatedId}-options`;
  const renderedMenuPosition = menuPosition ?? lastMenuPositionRef.current;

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
      const maxWidth = window.innerWidth - viewportPadding * 2;
      const width = Math.min(Math.max(rect.width, menuMinWidth), maxWidth);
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
  }, [isOpen, menuPosition, selectedValue]);

  const openOnInvalid = (event) => {
    event.preventDefault();
    setIsInvalid(true);
    setIsOpen(true);
    requestAnimationFrame(() => triggerRef.current?.focus());
  };

  const handleKeyDown = (event) => {
    if (event.key === "Escape" && isOpen) {
      event.stopPropagation();
      setIsOpen(false);
      triggerRef.current?.focus();
    }
  };

  return (
    <div
      ref={containerRef}
      className={`relative ${wrapperClassName}`}
      onKeyDown={handleKeyDown}
    >
      <select
        aria-hidden="true"
        tabIndex={-1}
        name={name}
        value={selectedValue}
        required={required}
        disabled={disabled}
        title={required ? requiredMessage : undefined}
        onChange={() => {}}
        onInvalid={openOnInvalid}
        className="theme-dropdown-native"
      >
        {children}
      </select>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={listboxId}
        aria-required={required || undefined}
        aria-invalid={isInvalid || undefined}
        disabled={disabled}
        onClick={() => setIsOpen((open) => !open)}
        className={`theme-dropdown-trigger ${fullWidth ? "w-full" : "w-auto"} ${className}`}
      >
        <span className="min-w-0 flex-1 truncate text-left">
          {selectedOption?.label ?? selectedValue}
        </span>
        <ChevronDown
          className="h-5 w-5 shrink-0 text-hunter-green"
          aria-hidden="true"
        />
      </button>
      {typeof document !== "undefined" && createPortal(
        <PopupPresence show={isOpen && Boolean(menuPosition)} duration={160}>
          {renderedMenuPosition && (
            <div
              ref={menuRef}
              id={listboxId}
              role="listbox"
              aria-label={ariaLabel}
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
                const selected = selectedValue === option.value;
                return (
                  <button
                    key={option.value}
                    ref={selected ? selectedOptionRef : null}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    disabled={option.disabled}
                    onClick={() => {
                      onValueChange(option.value);
                      setIsInvalid(false);
                      setIsOpen(false);
                      triggerRef.current?.focus();
                    }}
                    className={`rounded-lg px-3 py-2 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fern disabled:cursor-not-allowed disabled:opacity-50 ${
                      selected
                        ? "bg-fern font-semibold text-white"
                        : "text-evergreen hover:bg-lime-cream"
                    }`}
                  >
                    {option.description ? (
                      <span className="block">
                        <span className="block font-medium">{option.label}</span>
                        <span
                          className={`mt-0.5 block text-xs font-normal ${
                            selected ? "text-white/80" : "text-hunter-green"
                          }`}
                        >
                          Examples: {option.description}
                        </span>
                      </span>
                    ) : (
                      option.label
                    )}
                  </button>
                );
              })}
            </div>
            </div>
          )}
        </PopupPresence>,
        document.body,
      )}
      {isInvalid && (
        <p role="alert" className="mt-1 text-xs font-medium text-red-700">
          {requiredMessage}
        </p>
      )}
    </div>
  );
}
