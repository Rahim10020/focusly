import { describe, expect, it } from "vitest";
import { RecurrenceService } from "@/lib/domain/services/RecurrenceService";
import { DateTimeService } from "@/lib/domain/services/DateTimeService";
import type { Task } from "@/types";

const now = new Date(2026, 11, 24, 10).getTime();
const recurringTask = (overrides: Partial<Task>): Task =>
  ({
    id: "t1",
    title: "Arabic",
    completed: true,
    completedAt: now,
    createdAt: new Date(2026, 11, 1).getTime(),
    pomodoroCount: 3,
    tags: [],
    subTasks: [
      { id: "s1", title: "Read", completed: true, createdAt: 0 },
    ],
    isRecurring: true,
    recurrencePattern: "daily",
    recurrenceInterval: 1,
    ...overrides,
  }) as Task;

describe("RecurrenceService.generateNextOccurrence", () => {
  it("creates tomorrow's task, back to its starting state", () => {
    const next = RecurrenceService.generateNextOccurrence(
      recurringTask({ dueDate: new Date(2026, 11, 24, 23, 59).getTime() }),
      new Date(now),
    );

    expect(DateTimeService.toDateInput(next?.dueDate)).toBe("2026-12-25");
    expect(next).toMatchObject({ completed: false, pomodoroCount: 0 });
    expect(next?.id).not.toBe("t1");
    expect(next?.subTasks?.[0].completed).toBe(false);
  });

  it("skips the dates already missed", () => {
    const next = RecurrenceService.generateNextOccurrence(
      recurringTask({ dueDate: new Date(2026, 11, 10, 23, 59).getTime() }),
      new Date(now),
    );

    expect(DateTimeService.toDateInput(next?.dueDate)).toBe("2026-12-25");
  });

  it("stops after the end date", () => {
    const next = RecurrenceService.generateNextOccurrence(
      recurringTask({
        dueDate: new Date(2026, 11, 24, 23, 59).getTime(),
        recurrenceEndDate: "2026-12-24",
      }),
      new Date(now),
    );

    expect(next).toBeNull();
  });

  it("goes by the chosen days, every so many weeks", () => {
    // Thursday 24: in that week Friday, then nothing before the week of Jan 3
    const custom = {
      recurrencePattern: "custom" as const,
      recurrenceDaysOfWeek: [1, 5],
      recurrenceInterval: 2,
    };
    const next = (day: number) =>
      DateTimeService.toDateInput(
        RecurrenceService.generateNextOccurrence(
          recurringTask({
            ...custom,
            dueDate: new Date(2026, 11, day, 23, 59).getTime(),
          }),
          new Date(2026, 11, day, 10),
        )?.dueDate,
      );

    expect(next(24)).toBe("2026-12-25");
    expect(next(25)).toBe("2027-01-04");
  });
});
