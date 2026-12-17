import { useState, useRef, useEffect, useId } from "react";

type DropdownProps = {
  options: number[];
  defaultValue?: number;
  onChange?: (value: number) => void;
  label?: string;
  optionLabel?: string;
};

function Dropdown({
  options,
  defaultValue,
  onChange,
  label = "Maximum participants",
  optionLabel = "participants",
}: DropdownProps) {
  const initialValue = options.includes(defaultValue ?? -1)
    ? defaultValue!
    : options[0];

  const [selected, setSelected] = useState(initialValue);
  const [isOpen, setIsOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(
    Math.max(0, options.indexOf(initialValue)),
  );

  const dropdownRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const optionRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const id = useId();
  const listboxId = `${id}-listbox`;

  // Keep selection synchronised with the supplied default value.
  useEffect(() => {
    const nextValue = options.includes(defaultValue ?? -1)
      ? defaultValue!
      : options[0];

    setSelected(nextValue);
    setHighlightedIndex(Math.max(0, options.indexOf(nextValue)));
  }, [defaultValue, options]);

  // Close when clicking outside.
  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    }

    document.addEventListener("mousedown", handleOutsideClick);

    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
    };
  }, []);

  // Keep highlighted option visible.
  useEffect(() => {
    if (isOpen) {
      optionRefs.current[highlightedIndex]?.scrollIntoView({
        block: "nearest",
      });
    }
  }, [highlightedIndex, isOpen]);

  function selectOption(value: number) {
    setSelected(value);
    onChange?.(value);
    setIsOpen(false);
    triggerRef.current?.focus();
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLButtonElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();

      if (!isOpen) {
        setIsOpen(true);
        setHighlightedIndex(Math.max(0, options.indexOf(selected)));
      } else {
        setHighlightedIndex((prev) => (prev + 1) % options.length);
      }
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();

      if (!isOpen) {
        setIsOpen(true);
        setHighlightedIndex(Math.max(0, options.indexOf(selected)));
      } else {
        setHighlightedIndex(
          (prev) => (prev - 1 + options.length) % options.length,
        );
      }
    }

    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();

      if (!isOpen) {
        setIsOpen(true);
      } else {
        selectOption(options[highlightedIndex]);
      }
    }

    if (event.key === "Escape") {
      setIsOpen(false);
    }

    if (event.key === "Home") {
      event.preventDefault();
      setHighlightedIndex(0);
    }

    if (event.key === "End") {
      event.preventDefault();
      setHighlightedIndex(options.length - 1);
    }
  }

  return (
    <div ref={dropdownRef} className="relative w-full">
      <span id={`${id}-label`} className="sr-only">
        {label}
      </span>

      {/* Trigger */}
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={listboxId}
        aria-labelledby={`${id}-label`}
        onClick={() => {
          setIsOpen((prev) => !prev);
          setHighlightedIndex(Math.max(0, options.indexOf(selected)));
        }}
        onKeyDown={handleKeyDown}
        className="
          group flex w-full items-center justify-between
          rounded-lg border border-border
          bg-bg px-4 py-3.5
          text-sm sm:text-base text-text
          transition-all duration-200
          hover:border-primary/60
          focus-visible:outline-none
          focus-visible:ring-2
          focus-visible:ring-primary/50
          focus-visible:border-primary
        "
      >
        <span>
          {selected} {optionLabel}
        </span>

        <svg
          className={`h-4 w-4 text-text-muted transition-transform duration-300 ${
            isOpen ? "rotate-180" : ""
          }`}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>

      {/* Options panel */}
      <div
        id={listboxId}
        role="listbox"
        aria-labelledby={`${id}-label`}
        aria-hidden={!isOpen}
        className={`
          absolute left-0 top-full z-50 mt-2 w-full
          overflow-hidden rounded-lg
          border border-border bg-surface
          shadow-xl shadow-black/20
          transition-all duration-200 ease-out
          ${
            isOpen
              ? "visible translate-y-0 opacity-100"
              : "invisible -translate-y-2 opacity-0 pointer-events-none"
          }
        `}
      >
        <div className="max-h-56 overflow-y-auto p-1.5">
          {options.map((number, index) => {
            const isSelected = selected === number;
            const isHighlighted = highlightedIndex === index;

            return (
              <button
                key={number}
                ref={(element) => {
                  optionRefs.current[index] = element;
                }}
                type="button"
                role="option"
                aria-selected={isSelected}
                tabIndex={-1}
                onMouseEnter={() => setHighlightedIndex(index)}
                onClick={() => selectOption(number)}
                className={`
                  flex w-full items-center justify-between
                  rounded-md px-3 py-3
                  text-left text-sm
                  transition-colors duration-150
                  ${
                    isSelected
                      ? "bg-primary/15 text-primary font-medium"
                      : isHighlighted
                        ? "bg-bg text-text"
                        : "text-text-muted hover:bg-bg hover:text-text"
                  }
                `}
              >
                <span>
                  {number} {optionLabel}
                </span>

                {isSelected && (
                  <svg
                    className="h-4 w-4"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    aria-hidden="true"
                  >
                    <path d="m5 12 4 4L19 6" />
                  </svg>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default Dropdown;
