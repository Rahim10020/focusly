/**
 * @fileoverview Task reminders.
 * Decides which reminders are due at a given moment, without showing them.
 */

import type { Task } from "@/types";
import { TIME_MS } from "@/constants";
import { DateTimeService } from "./DateTimeService";

export interface TaskReminder {
  /** Identifies this reminder for good, so that it is only shown once */
  key: string;
  taskId: string;
  title: string;
  body: string;
}

/** Late enough for a tab whose timers are slowed down in the background */
const START_WINDOW_MS = 5 * TIME_MS.MINUTE;

export class ReminderService {
  /**
   * Lists the reminders that apply now. The caller drops those already shown.
   */
  static getDueReminders(
    tasks: Task[],
    now: number = Date.now(),
  ): TaskReminder[] {
    return tasks.flatMap((task) => {
      const reminder = ReminderService.getReminder(task, now);
      return reminder ? [reminder] : [];
    });
  }

  private static getReminder(task: Task, now: number): TaskReminder | null {
    if (task.completed || task.failedAt || task.status === "cancelled") {
      return null;
    }

    const today = DateTimeService.toDateInput(now);
    const yesterday = DateTimeService.toDateInput(
      DateTimeService.addDaysToDate(new Date(now), -1).getTime(),
    );
    const startDay = DateTimeService.toDateInput(task.startDate);
    const dueDay = DateTimeService.toDateInput(task.dueDate);

    if (task.startDate && task.startTime) {
      const [hours, minutes] = task.startTime.split(":").map(Number);
      const start = new Date(task.startDate).setHours(hours, minutes, 0, 0);
      const timeUntilStart = start - now;

      if (timeUntilStart > 0 && timeUntilStart <= TIME_MS.HOUR) {
        const minutesLeft = Math.ceil(timeUntilStart / TIME_MS.MINUTE);
        return {
          key: `soon:${task.id}:${start}`,
          taskId: task.id,
          title: `Task starting soon: ${task.title}`,
          body: `Starts in ${minutesLeft} minute${minutesLeft > 1 ? "s" : ""}`,
        };
      }
      if (timeUntilStart <= 0 && timeUntilStart > -START_WINDOW_MS) {
        return {
          key: `now:${task.id}:${start}`,
          taskId: task.id,
          title: `Task starting now: ${task.title}`,
          body: task.notes || "Time to focus!",
        };
      }
    }

    if (dueDay && dueDay === today) {
      return {
        key: `due:${task.id}:${today}`,
        taskId: task.id,
        title: `Task due today: ${task.title}`,
        body: task.notes || "Don't forget this task!",
      };
    }
    if (dueDay && dueDay === yesterday) {
      return {
        key: `overdue:${task.id}:${dueDay}`,
        taskId: task.id,
        title: `Overdue task: ${task.title}`,
        body: "This task was due yesterday.",
      };
    }
    if (!task.startTime && startDay && startDay === today) {
      return {
        key: `start:${task.id}:${today}`,
        taskId: task.id,
        title: `Task scheduled for today: ${task.title}`,
        body: task.notes || "Don't forget this task!",
      };
    }
    return null;
  }
}
