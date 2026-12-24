import { describe, expect, it } from "vitest";
import { ReminderService } from "@/lib/domain/services/ReminderService";
import type { Task } from "@/types";

const now = new Date(2026, 11, 24, 14, 0).getTime();
const day = (date: number, hours = 0) =>
  new Date(2026, 11, date, hours).getTime();
const titles = (task: Partial<Task>, at = now) =>
  ReminderService.getDueReminders(
    [{ id: "t1", title: "Report", completed: false, ...task } as Task],
    at,
  ).map(({ title }) => title);

describe("ReminderService", () => {
  it("reminds an hour before the start time, then at the start", () => {
    const task = { startDate: day(24), startTime: "14:30" };

    expect(titles(task)).toEqual(["Task starting soon: Report"]);
    expect(titles(task, now + 31 * 60 * 1000)).toEqual([
      "Task starting now: Report",
    ]);
    expect(titles(task, now + 60 * 60 * 1000)).toEqual([]);
  });

  it("reminds of a task that starts today", () => {
    expect(titles({ startDate: day(24) })).toEqual([
      "Task scheduled for today: Report",
    ]);
    expect(titles({ startDate: day(25) })).toEqual([]);
  });

  it("only calls a task overdue once its due day has passed", () => {
    expect(titles({ dueDate: day(24) })).toEqual(["Task due today: Report"]);
    expect(titles({ dueDate: day(23, 23) })).toEqual(["Overdue task: Report"]);
    expect(titles({ dueDate: day(20) })).toEqual([]);
  });

  it("leaves finished, failed and cancelled tasks alone", () => {
    const dueDate = day(24);

    expect(titles({ dueDate, completed: true })).toEqual([]);
    expect(titles({ dueDate, failedAt: now })).toEqual([]);
    expect(titles({ dueDate, status: "cancelled" })).toEqual([]);
  });
});
