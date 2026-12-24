/**
 * @fileoverview ScheduleDuration component — redesigned.
 */

import { useMemo, useState } from "react";
import DatePicker from "@/components/ui/DatePicker";
import NumberInput from "@/components/ui/NumberInput";
import TimePicker from "@/components/ui/TimePicker";
import {
  CalendarIcon,
  ClockIcon,
  CaretDownMdIcon,
} from "@/components/shared/icons";
import { DateTimeService } from "@/lib/domain/services/DateTimeService";

interface ScheduleDurationProps {
  startDate: string;
  dueDate: string;
  startTime: string;
  endTime: string;
  estimatedDuration: string;
  onStartDateChange: (value: string) => void;
  onDueDateChange: (value: string) => void;
  onStartTimeChange: (value: string) => void;
  onEndTimeChange: (value: string) => void;
  onDurationChange: (value: string) => void;
}

// ─── Helpers ────────────────────────────────────────────────────────────────

/**
 * Formate une durée en minutes (ex: "2h 30min" ou "45min")
 */
function formatDuration(minutes: number): string {
  if (minutes <= 0) return "";
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h > 0 && m > 0) return `${h}h ${m}min`;
  if (h > 0) return `${h}h`;
  return `${m}min`;
}

/**
 * Calcule la durée en minutes entre deux heures (HH:mm)
 */
function calcDurationMinutes(start: string, end: string): number | null {
  if (!start || !end) return null;
  const result = DateTimeService.calculateTimeDuration(start, end);
  return result ? parseInt(result, 10) : null;
}

/**
 * Calcule la différence de jours entre deux dates
 */
function calcDaysDiff(start: string, due: string): number | null {
  if (!start || !due) return null;
  try {
    const diff = Math.round(
      (new Date(due).getTime() - new Date(start).getTime()) / 86_400_000,
    );
    return diff;
  } catch {
    return null;
  }
}

// ─── Sub-components ─────────────────────────────────────────────────────────

function SectionLabel({
  icon,
  children,
}: {
  icon: React.ReactNode;
  children: string;
}) {
  return (
    <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground uppercase tracking-wide mb-3">
      {icon}
      {children}
    </p>
  );
}

function FieldLabel({ children }: { children: string }) {
  return (
    <span className="block text-[11px] text-muted-foreground mb-1">
      {children}
    </span>
  );
}

function HintText({
  children,
  danger,
}: {
  children: React.ReactNode;
  danger?: boolean;
}) {
  return (
    <p
      className={`text-xs mt-2 min-h-4 transition-opacity ${
        children ? "opacity-100" : "opacity-0"
      } ${danger ? "text-destructive" : "text-muted-foreground"}`}
    >
      {children ?? "\u00A0"}
    </p>
  );
}

// ─── Main component ─────────────────────────────────────────────────────────

export default function ScheduleDuration({
  startDate,
  dueDate,
  startTime,
  endTime,
  estimatedDuration,
  onStartDateChange,
  onDueDateChange,
  onStartTimeChange,
  onEndTimeChange,
  onDurationChange,
}: ScheduleDurationProps) {
  const [today] = useState(() => DateTimeService.toDateInput(Date.now()));

  // Only when a time changes: a duration typed by hand stays otherwise
  const updateDuration = (start: string, end: string) => {
    const minutes = calcDurationMinutes(start, end);
    if (minutes !== null) onDurationChange(minutes.toString());
  };

  // Derived display values
  const durationMinutes = useMemo(
    () => (estimatedDuration ? parseInt(estimatedDuration, 10) : null),
    [estimatedDuration],
  );

  const durationLabel =
    durationMinutes && durationMinutes > 0
      ? formatDuration(durationMinutes)
      : "-- : --";

  const daysDiff = useMemo(
    () => calcDaysDiff(startDate, dueDate),
    [startDate, dueDate],
  );

  const dateHint = useMemo(() => {
    if (!startDate && !dueDate) return null;
    if (daysDiff === null) return null;
    if (daysDiff < 0)
      return { text: "End date is before start date", danger: true };
    if (daysDiff === 0) return { text: "Same day", danger: false };
    return {
      text: `${daysDiff} day${daysDiff > 1 ? "s" : ""}`,
      danger: false,
    };
  }, [startDate, dueDate, daysDiff]);

  const showDurationInput = durationMinutes !== null && durationMinutes > 0;

  return (
    <div className="space-y-4">
      <h3 className="text-base font-semibold text-foreground">
        Schedule & Duration
      </h3>

      <div className="rounded-lg border border-border overflow-hidden bg-background">
        {/* ── Zone 1 : Période ── */}
        <div className="px-5 py-4 border-b border-border">
          <SectionLabel
            icon={<CalendarIcon size={13} className="text-muted-foreground" />}
          >
            Period
          </SectionLabel>

          <div className="flex flex-col items-stretch gap-3 md:flex-row md:items-end">
            <div className="w-full md:flex-1">
              <FieldLabel>Start</FieldLabel>
              <DatePicker
                aria-label="Start date"
                value={startDate}
                onChange={onStartDateChange}
                min={today}
                className="bg-muted/40"
              />
            </div>

            <div className="hidden shrink-0 pb-2.5 md:block">
              <CaretDownMdIcon
                size={16}
                className="text-muted-foreground rotate-90"
              />
            </div>

            <div className="w-full md:flex-1">
              <FieldLabel>End</FieldLabel>
              <DatePicker
                aria-label="End date"
                value={dueDate}
                onChange={onDueDateChange}
                min={startDate || today}
                className="bg-muted/40"
              />
            </div>
          </div>

          <HintText danger={dateHint?.danger}>{dateHint?.text}</HintText>
        </div>

        {/* ── Zone 2 : Créneau ── */}
        <div className="px-5 py-4">
          <SectionLabel
            icon={<ClockIcon size={13} className="text-muted-foreground" />}
          >
            Time Slot
          </SectionLabel>

          <div className="flex flex-col items-stretch gap-3 md:flex-row md:items-end">
            {/* Start time */}
            <div className="w-full md:flex-1">
              <FieldLabel>Start</FieldLabel>
              <TimePicker
                aria-label="Start time"
                value={startTime}
                onChange={(value) => {
                  onStartTimeChange(value);
                  updateDuration(value, endTime);
                }}
                className="bg-muted/40"
              />
            </div>

            {/* Duration badge */}
            <div className="w-full pb-1.5 md:w-auto md:shrink-0">
              <span
                className={`
                  inline-flex items-center justify-center
                  px-3.5 py-1.5 rounded-full text-sm font-medium
                  w-full border transition-all duration-200 md:min-w-20 md:w-auto
                  ${
                    showDurationInput
                      ? "bg-primary/10 border-primary/20 text-primary"
                      : "bg-muted/40 border-border text-muted-foreground"
                  }
                `}
              >
                {durationLabel}
              </span>
            </div>

            {/* End time */}
            <div className="w-full md:flex-1">
              <FieldLabel>End</FieldLabel>
              <TimePicker
                aria-label="End time"
                value={endTime}
                onChange={(value) => {
                  onEndTimeChange(value);
                  updateDuration(startTime, value);
                }}
                className="bg-muted/40"
              />
            </div>
          </div>

          {/* Editable minutes field — shown only when duration is set */}
          {showDurationInput && (
            <div className="flex flex-col items-start gap-2 mt-3 md:flex-row md:items-center">
              <span className="text-xs text-muted-foreground">
                Duration (min)
              </span>
              <div className="w-full md:w-32">
                <NumberInput
                  aria-label="Duration in minutes"
                  value={estimatedDuration}
                  onChange={onDurationChange}
                  min={1}
                  clearable
                  placeholder="60"
                  className="bg-muted/40 border-border"
                />
              </div>
              <span className="text-xs text-muted-foreground">
                {estimatedDuration &&
                  `= ${formatDuration(parseInt(estimatedDuration, 10))}`}
              </span>
            </div>
          )}

          <HintText>
            {showDurationInput ? `${estimatedDuration} minutes total` : null}
          </HintText>
        </div>
      </div>
    </div>
  );
}
