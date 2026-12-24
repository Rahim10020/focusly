/**
 * @fileoverview TaskModalFullscreen component for fullscreen mode content.
 */

import TaskTitleInput from "../forms/TaskTitleInput";
import PrioritySelector from "../forms/PrioritySelector";
import ScheduleDuration from "../forms/ScheduleDuration";
import Checkbox from "@/components/ui/Checkbox";
import DatePicker from "@/components/ui/DatePicker";
import NumberInput from "@/components/ui/NumberInput";
import Select from "@/components/ui/Select";
import { Priority } from "@/types";

interface TaskModalFullscreenProps {
  title: string;
  priority: Priority | undefined;
  startDate: string;
  dueDate: string;
  startTime: string;
  endTime: string;
  estimatedDuration: string;
  isRecurring: boolean;
  recurrencePattern: "daily" | "weekly" | "monthly" | "custom";
  recurrenceInterval: string;
  recurrenceDaysOfWeek: number[];
  recurrenceEndDate: string;
  onTitleChange: (value: string) => void;
  onPriorityChange: (value: Priority | undefined) => void;
  onStartDateChange: (value: string) => void;
  onDueDateChange: (value: string) => void;
  onStartTimeChange: (value: string) => void;
  onEndTimeChange: (value: string) => void;
  onDurationChange: (value: string) => void;
  onIsRecurringChange: (value: boolean) => void;
  onRecurrencePatternChange: (
    value: "daily" | "weekly" | "monthly" | "custom",
  ) => void;
  onRecurrenceIntervalChange: (value: string) => void;
  onRecurrenceDaysOfWeekChange: (value: number[]) => void;
  onRecurrenceEndDateChange: (value: string) => void;
}

const REPEAT_OPTIONS = [
  { value: "daily" as const, label: "Daily" },
  { value: "weekly" as const, label: "Weekly" },
  { value: "monthly" as const, label: "Monthly" },
  { value: "custom" as const, label: "Custom" },
];

const DAYS_OF_WEEK = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export default function TaskModalFullscreen({
  title,
  priority,
  startDate,
  dueDate,
  startTime,
  endTime,
  estimatedDuration,
  isRecurring,
  recurrencePattern,
  recurrenceInterval,
  recurrenceDaysOfWeek,
  recurrenceEndDate,
  onTitleChange,
  onPriorityChange,
  onStartDateChange,
  onDueDateChange,
  onStartTimeChange,
  onEndTimeChange,
  onDurationChange,
  onIsRecurringChange,
  onRecurrencePatternChange,
  onRecurrenceIntervalChange,
  onRecurrenceDaysOfWeekChange,
  onRecurrenceEndDateChange,
}: TaskModalFullscreenProps) {
  const toggleDay = (day: number) => {
    if (recurrenceDaysOfWeek.includes(day)) {
      onRecurrenceDaysOfWeekChange(
        recurrenceDaysOfWeek.filter((d) => d !== day),
      );
    } else {
      onRecurrenceDaysOfWeekChange([...recurrenceDaysOfWeek, day]);
    }
  };

  return (
    <div className="max-w-4xl mx-auto py-12 space-y-12">
      <TaskTitleInput value={title} onChange={onTitleChange} autoFocus />

      <PrioritySelector value={priority} onChange={onPriorityChange} />

      <div className="border-t border-border" />

      <ScheduleDuration
        startDate={startDate}
        dueDate={dueDate}
        startTime={startTime}
        endTime={endTime}
        estimatedDuration={estimatedDuration}
        onStartDateChange={onStartDateChange}
        onDueDateChange={onDueDateChange}
        onStartTimeChange={onStartTimeChange}
        onEndTimeChange={onEndTimeChange}
        onDurationChange={onDurationChange}
      />

      <div className="border-t border-border pt-6 space-y-4">
        <div className="flex items-center gap-3">
          <Checkbox
            id="isRecurringFullscreen"
            checked={isRecurring}
            onChange={(e) => onIsRecurringChange(e.target.checked)}
          />
          <label
            htmlFor="isRecurringFullscreen"
            className="text-sm font-medium text-foreground cursor-pointer"
          >
            Recurring task
          </label>
        </div>

        {isRecurring && (
          <div className="space-y-4 pl-7 max-w-xs">
            <div className="flex flex-col gap-2">
              <label className="text-sm font-medium text-foreground">
                Repeat
              </label>
              <Select
                aria-label="Repeat"
                value={recurrencePattern}
                options={REPEAT_OPTIONS}
                onChange={onRecurrencePatternChange}
              />
            </div>

            <div className="flex flex-col gap-2">
              <label className="text-sm font-medium text-foreground">
                Every
              </label>
              <div className="flex items-center gap-2">
                <div className="w-32">
                  <NumberInput
                    aria-label="Repeat every"
                    min={1}
                    max={30}
                    value={recurrenceInterval}
                    onChange={onRecurrenceIntervalChange}
                    className="border-border"
                  />
                </div>
                <span className="text-sm text-muted-foreground">
                  {recurrencePattern === "daily"
                    ? parseInt(recurrenceInterval) === 1
                      ? "day"
                      : "days"
                    : recurrencePattern === "weekly" ||
                        recurrencePattern === "custom"
                      ? parseInt(recurrenceInterval) === 1
                        ? "week"
                        : "weeks"
                      : recurrencePattern === "monthly"
                        ? parseInt(recurrenceInterval) === 1
                          ? "month"
                          : "months"
                        : ""}
                </span>
              </div>
            </div>

            {recurrencePattern === "custom" && (
              <div className="flex flex-col gap-2">
                <label className="text-sm font-medium text-foreground">
                  Days of week
                </label>
                <div className="flex gap-2">
                  {DAYS_OF_WEEK.map((day, index) => (
                    <button
                      key={day}
                      type="button"
                      onClick={() => toggleDay(index)}
                      className={`h-8 w-8 rounded-full text-xs font-medium transition-colors ${
                        recurrenceDaysOfWeek.includes(index)
                          ? "bg-primary text-white"
                          : "bg-muted text-muted-foreground hover:bg-muted/80"
                      }`}
                    >
                      {day}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-col gap-2">
              <label className="text-sm font-medium text-foreground">
                End date (optional)
              </label>
              <DatePicker
                aria-label="Repeat end date"
                value={recurrenceEndDate}
                onChange={onRecurrenceEndDateChange}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
