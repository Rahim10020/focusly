/**
 * @fileoverview Date field with a calendar in the app's own style.
 * Takes and returns "YYYY-MM-DD", or "" when there is no date.
 */

"use client";

import { KeyboardEvent, useEffect, useRef, useState } from "react";
import {
  addDays,
  addMonths,
  addYears,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameMonth,
  startOfMonth,
  startOfWeek,
} from "date-fns";
import { enUS } from "date-fns/locale";
import {
  CalendarIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
} from "@/components/shared/icons";
import { DateTimeService } from "@/lib/domain/services/DateTimeService";
import FieldPanel from "./FieldPanel";
import { FIELD_CLASSES } from "./fieldStyles";

interface DatePickerProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  /** First day that can be picked, "YYYY-MM-DD" */
  min?: string;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
  "aria-label"?: string;
}

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

const toDate = (value: string | undefined) => {
  const timestamp = DateTimeService.parseDateInput(value);
  return timestamp === undefined ? null : new Date(timestamp);
};

const toValue = (date: Date) => format(date, "yyyy-MM-dd");

export default function DatePicker({
  id,
  value,
  onChange,
  min,
  placeholder = "Select a date",
  className = "",
  disabled,
  "aria-label": ariaLabel,
}: DatePickerProps) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const selected = toDate(value);
  const label = selected
    ? format(selected, "MMM d, yyyy", { locale: enUS })
    : placeholder;

  const close = () => {
    setOpen(false);
    triggerRef.current?.focus({ preventScroll: true });
  };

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
        <span
          className={`truncate ${selected ? "" : "text-muted-foreground"}`}
        >
          {label}
        </span>
        <CalendarIcon size={16} className="shrink-0 text-muted-foreground" />
      </button>

      {open && (
        <FieldPanel
          anchorRef={triggerRef}
          onClose={() => setOpen(false)}
          label="Choose a date"
          className="w-72 p-3"
        >
          <Calendar
            selected={selected}
            min={min}
            onPick={(next) => {
              onChange(next);
              close();
            }}
          />
        </FieldPanel>
      )}
    </>
  );
}

interface CalendarProps {
  selected: Date | null;
  min?: string;
  onPick: (value: string) => void;
}

function Calendar({ selected, min, onPick }: CalendarProps) {
  const today = toValue(new Date());
  const selectedValue = selected ? toValue(selected) : "";
  const gridRef = useRef<HTMLDivElement>(null);
  const isBlocked = (day: string) => Boolean(min && day < min);

  // The day that the arrow keys move from; its month is the one shown
  const [cursor, setCursor] = useState<Date>(
    () => selected ?? toDate(isBlocked(today) ? min : today) ?? new Date(),
  );
  const cursorValue = toValue(cursor);
  // Keyboard moves take the focus along, the month arrows keep it
  const shouldFocusDay = useRef(true);

  useEffect(() => {
    if (!shouldFocusDay.current) return;
    gridRef.current
      ?.querySelector<HTMLElement>(`[data-day="${cursorValue}"]`)
      ?.focus({ preventScroll: true });
  }, [cursorValue]);

  const days = eachDayOfInterval({
    start: startOfWeek(startOfMonth(cursor)),
    end: endOfWeek(endOfMonth(cursor)),
  });

  const showMonth = (step: number) => {
    shouldFocusDay.current = false;
    setCursor(addMonths(cursor, step));
  };

  const handleKeyDown = (event: KeyboardEvent) => {
    const moves: Record<string, () => Date> = {
      ArrowLeft: () => addDays(cursor, -1),
      ArrowRight: () => addDays(cursor, 1),
      ArrowUp: () => addDays(cursor, -7),
      ArrowDown: () => addDays(cursor, 7),
      Home: () => startOfWeek(cursor),
      End: () => addDays(startOfWeek(cursor), 6),
      PageUp: () =>
        event.shiftKey ? addYears(cursor, -1) : addMonths(cursor, -1),
      PageDown: () =>
        event.shiftKey ? addYears(cursor, 1) : addMonths(cursor, 1),
    };
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    shouldFocusDay.current = true;
    setCursor(move());
  };

  const navClasses =
    "w-8 h-8 flex items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-accent transition-all cursor-pointer focus-ring";

  return (
    <>
      <div className="flex items-center justify-between mb-2">
        <button
          type="button"
          onClick={() => showMonth(-1)}
          aria-label="Previous month"
          className={navClasses}
        >
          <ChevronLeftIcon size={16} />
        </button>
        <span aria-live="polite" className="text-sm font-semibold">
          {format(cursor, "MMMM yyyy", { locale: enUS })}
        </span>
        <button
          type="button"
          onClick={() => showMonth(1)}
          aria-label="Next month"
          className={navClasses}
        >
          <ChevronRightIcon size={16} />
        </button>
      </div>

      <div className="grid grid-cols-7 mb-1" aria-hidden="true">
        {WEEKDAYS.map((day) => (
          <span
            key={day}
            className="py-1 text-center text-xs text-muted-foreground"
          >
            {day}
          </span>
        ))}
      </div>

      <div
        ref={gridRef}
        onKeyDown={handleKeyDown}
        className="grid grid-cols-7 gap-y-1 justify-items-center"
      >
        {days.map((day) => {
          const dayValue = toValue(day);
          const isSelected = dayValue === selectedValue;
          const blocked = isBlocked(dayValue);
          return (
            <button
              key={dayValue}
              type="button"
              data-day={dayValue}
              tabIndex={dayValue === cursorValue ? 0 : -1}
              // Not `disabled`: the arrow keys must be able to cross these days
              aria-disabled={blocked}
              aria-pressed={isSelected}
              aria-current={dayValue === today ? "date" : undefined}
              aria-label={format(day, "EEEE, MMMM d, yyyy", { locale: enUS })}
              onClick={() => !blocked && onPick(dayValue)}
              className={`w-8 h-8 rounded-full text-sm transition-colors focus-ring ${
                isSelected
                  ? "bg-primary text-white font-medium"
                  : dayValue === today
                    ? "text-primary font-semibold"
                    : isSameMonth(day, cursor)
                      ? "text-foreground"
                      : "text-text-subtle"
              } ${
                blocked
                  ? "opacity-40 cursor-not-allowed"
                  : `cursor-pointer ${isSelected ? "" : "hover:bg-accent"}`
              }`}
            >
              {day.getDate()}
            </button>
          );
        })}
      </div>

      <div className="flex items-center justify-between mt-2 pt-2 border-t border-border">
        <button
          type="button"
          onClick={() => onPick("")}
          disabled={!selectedValue}
          className="px-2 py-1 rounded-lg text-sm text-muted-foreground hover:text-foreground hover:bg-accent transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed focus-ring"
        >
          Clear
        </button>
        <button
          type="button"
          onClick={() => onPick(today)}
          disabled={isBlocked(today)}
          className="px-2 py-1 rounded-lg text-sm font-medium text-primary hover:bg-accent transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed focus-ring"
        >
          Today
        </button>
      </div>
    </>
  );
}
