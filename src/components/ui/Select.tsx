/**
 * @fileoverview Select field in the app's own style.
 */

"use client";

import { KeyboardEvent, useEffect, useId, useRef, useState } from "react";
import { CaretDownMdIcon, CheckIcon } from "@/components/shared/icons";
import FieldPanel from "./FieldPanel";
import { FIELD_CLASSES } from "./fieldStyles";

interface SelectOption<T extends string> {
  value: T;
  label: string;
}

interface SelectProps<T extends string> {
  id?: string;
  value: T;
  options: SelectOption<T>[];
  onChange: (value: T) => void;
  className?: string;
  disabled?: boolean;
  "aria-label"?: string;
}

export default function Select<T extends string>({
  id,
  value,
  options,
  onChange,
  className = "",
  disabled,
  "aria-label": ariaLabel,
}: SelectProps<T>) {
  const listId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const activeRef = useRef<HTMLLIElement>(null);
  const [open, setOpen] = useState(false);
  const selectedIndex = options.findIndex((option) => option.value === value);
  const [activeIndex, setActiveIndex] = useState(0);

  const openList = () => {
    setActiveIndex(Math.max(selectedIndex, 0));
    setOpen(true);
  };

  const choose = (index: number) => {
    const option = options[index];
    if (option && option.value !== value) onChange(option.value);
    setOpen(false);
    triggerRef.current?.focus({ preventScroll: true });
  };

  useEffect(() => {
    if (open) activeRef.current?.scrollIntoView?.({ block: "nearest" });
  }, [open, activeIndex]);

  // Focus stays on the field; the active option is announced through it
  const handleKeyDown = (event: KeyboardEvent) => {
    const { key } = event;
    if (!open) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(key)) {
        event.preventDefault();
        openList();
      }
      return;
    }

    if (key === "Tab") {
      setOpen(false);
      return;
    }

    if (key === "Enter" || key === " ") {
      event.preventDefault();
      choose(activeIndex);
      return;
    }

    const last = options.length - 1;
    let next = -1;
    if (key === "ArrowDown") next = Math.min(activeIndex + 1, last);
    else if (key === "ArrowUp") next = Math.max(activeIndex - 1, 0);
    else if (key === "Home") next = 0;
    else if (key === "End") next = last;
    else if (key.length === 1) {
      const letter = key.toLowerCase();
      for (let step = 1; step <= options.length; step++) {
        const index = (activeIndex + step) % options.length;
        if (options[index].label.toLowerCase().startsWith(letter)) {
          next = index;
          break;
        }
      }
    }

    if (next >= 0) {
      event.preventDefault();
      setActiveIndex(next);
    }
  };

  return (
    <>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open ? `${listId}-${activeIndex}` : undefined}
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : openList())}
        onKeyDown={handleKeyDown}
        className={`${FIELD_CLASSES} ${className}`}
      >
        <span className="truncate">{options[selectedIndex]?.label}</span>
        <CaretDownMdIcon
          size={16}
          className="shrink-0 text-muted-foreground"
        />
      </button>

      {open && (
        <FieldPanel
          anchorRef={triggerRef}
          onClose={() => setOpen(false)}
          matchWidth
          className="py-1"
        >
          <ul id={listId} role="listbox" aria-label={ariaLabel}>
            {options.map((option, index) => {
              const isSelected = index === selectedIndex;
              const isActive = index === activeIndex;
              return (
                <li
                  key={option.value}
                  ref={isActive ? activeRef : undefined}
                  id={`${listId}-${index}`}
                  role="option"
                  aria-selected={isSelected}
                  onMouseEnter={() => setActiveIndex(index)}
                  onClick={() => choose(index)}
                  className={`flex items-center justify-between gap-3 px-4 py-2 text-sm cursor-pointer ${
                    isActive ? "bg-accent" : ""
                  } ${isSelected ? "font-medium text-primary" : ""}`}
                >
                  {option.label}
                  {isSelected && <CheckIcon size={16} />}
                </li>
              );
            })}
          </ul>
        </FieldPanel>
      )}
    </>
  );
}
