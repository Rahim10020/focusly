/**
 * @fileoverview Time field in the app's own style.
 * Takes and returns "HH:mm" on 24 hours, or "" when there is no time.
 */

"use client";

import { useEffect, useRef, useState } from "react";
import { ClockIcon } from "@/components/shared/icons";
import { DateTimeService } from "@/lib/domain/services/DateTimeService";
import FieldPanel from "./FieldPanel";
import Input from "./Input";
import { FIELD_CLASSES } from "./fieldStyles";

interface TimePickerProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
  "aria-label"?: string;
}

const pad = (value: number) => String(value).padStart(2, "0");
const HOURS = Array.from({ length: 24 }, (_, hour) => pad(hour));
const MINUTES = Array.from({ length: 12 }, (_, step) => pad(step * 5));

export default function TimePicker({
  id,
  value,
  onChange,
  placeholder = "Select a time",
  className = "",
  disabled,
  "aria-label": ariaLabel,
}: TimePickerProps) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const time = DateTimeService.parseTimeInput(value) ?? "";
  const label = time || placeholder;

  return (
    <>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={ariaLabel ? `${ariaLabel}: ${label}` : undefined}
        disabled={disabled}
        onClick={() => setOpen((prev) => !prev)}
        className={`${FIELD_CLASSES} ${className}`}
      >
        <span className={`truncate ${time ? "" : "text-muted-foreground"}`}>
          {label}
        </span>
        <ClockIcon size={16} className="shrink-0 text-muted-foreground" />
      </button>

      {open && (
        <FieldPanel
          anchorRef={triggerRef}
          onClose={() => setOpen(false)}
          label="Choose a time"
          className="w-48 p-3"
        >
          <TimePanel
            time={time}
            onChange={onChange}
            onDone={() => {
              setOpen(false);
              triggerRef.current?.focus({ preventScroll: true });
            }}
          />
        </FieldPanel>
      )}
    </>
  );
}

interface TimePanelProps {
  time: string;
  onChange: (value: string) => void;
  onDone: () => void;
}

function TimePanel({ time, onChange, onDone }: TimePanelProps) {
  const [hour = "", minute = ""] = time ? time.split(":") : [];
  // Minutes go by 5 in the list; any other minute is typed here
  const [typed, setTyped] = useState<string | null>(null);
  const typedTime = typed ? DateTimeService.parseTimeInput(typed) : null;

  const pick = (next: string) => {
    setTyped(null);
    onChange(next);
  };

  const applyTyped = () => {
    if (typedTime) onChange(typedTime);
    setTyped(null);
  };

  return (
    <>
      <Input
        type="text"
        inputMode="numeric"
        aria-label="Time, for example 14:05"
        placeholder="HH:MM"
        maxLength={5}
        value={typed ?? time}
        onChange={(event) => {
          setTyped(event.target.value);
          // Kept at once when complete, in case the panel is closed from outside
          const next = DateTimeService.parseTimeInput(event.target.value);
          if (next && event.target.value.length >= 4) onChange(next);
        }}
        onBlur={applyTyped}
        onKeyDown={(event) => {
          if (event.key !== "Enter") return;
          event.preventDefault();
          if (typed && !typedTime) return;
          applyTyped();
          onDone();
        }}
        className="border-border text-center"
      />

      <div className="flex gap-2 mt-3">
        <TimeColumn
          label="Hours"
          options={HOURS}
          selected={hour}
          onPick={(next) => pick(`${next}:${minute || "00"}`)}
          autoFocus
        />
        <TimeColumn
          label="Minutes"
          options={MINUTES}
          selected={minute}
          onPick={(next) => {
            pick(`${hour || pad(new Date().getHours())}:${next}`);
            onDone();
          }}
        />
      </div>

      <div className="mt-2 pt-2 border-t border-border">
        <button
          type="button"
          onClick={() => {
            pick("");
            onDone();
          }}
          disabled={!time}
          className="px-2 py-1 rounded-lg text-sm text-muted-foreground hover:text-foreground hover:bg-accent transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed focus-ring"
        >
          Clear
        </button>
      </div>
    </>
  );
}

interface TimeColumnProps {
  label: string;
  options: string[];
  selected: string;
  onPick: (value: string) => void;
  autoFocus?: boolean;
}

function TimeColumn({
  label,
  options,
  selected,
  onPick,
  autoFocus,
}: TimeColumnProps) {
  const columnRef = useRef<HTMLDivElement>(null);
  const focusable = options.includes(selected)
    ? selected
    : label === "Hours"
      ? pad(new Date().getHours())
      : options[0];

  // On opening, show the current value in the middle of the column
  useEffect(() => {
    const column = columnRef.current;
    const button = column?.querySelector<HTMLElement>('[tabindex="0"]');
    if (!column || !button) return;
    column.scrollTop =
      button.offsetTop - column.clientHeight / 2 + button.offsetHeight / 2;
    if (autoFocus) button.focus({ preventScroll: true });
  }, [autoFocus]);

  const handleKeyDown = (event: React.KeyboardEvent) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const buttons = Array.from(
      event.currentTarget.querySelectorAll<HTMLElement>("button"),
    );
    const index = buttons.indexOf(document.activeElement as HTMLElement);
    buttons[(index + step + buttons.length) % buttons.length]?.focus();
  };

  return (
    <div
      ref={columnRef}
      role="group"
      aria-label={label}
      onKeyDown={handleKeyDown}
      className="relative flex-1 h-44 overflow-y-auto space-y-1"
    >
      {options.map((option) => (
        <button
          key={option}
          type="button"
          tabIndex={option === focusable ? 0 : -1}
          aria-pressed={option === selected}
          onClick={() => onPick(option)}
          className={`block w-full py-1.5 rounded-lg text-center text-sm transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring ${
            option === selected
              ? "bg-primary text-white font-medium"
              : "hover:bg-accent"
          }`}
        >
          {option}
        </button>
      ))}
    </div>
  );
}
