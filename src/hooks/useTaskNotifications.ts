/**
 * @fileoverview Task reminders hook.
 * Watches the tasks stored on the device, whatever the page, and reminds the
 * user of start times and due dates.
 */

import { useEffect } from "react";
import type { Task } from "@/types";
import { TIME_MS } from "@/constants";
import { ReminderService } from "@/lib/domain/services/ReminderService";
import { StorageService } from "@/lib/domain/services/StorageService";
import { showBrowserNotification } from "@/lib/utils/browserNotification";
import { playNotificationSound } from "@/lib/utils/notificationSounds";
import { useAppToast } from "@/hooks/useAppToast";

const REMINDER_MEMORY_MS = 7 * TIME_MS.DAY;

/**
 * Returns the reminders not shown yet, and remembers them as shown.
 */
function takeNewReminders(now: number) {
  const tasks = StorageService.getLocal<Task[]>("TASKS") ?? [];
  const shown =
    StorageService.getLocal<Record<string, number>>("SHOWN_REMINDERS") ?? {};
  const reminders = ReminderService.getDueReminders(tasks, now).filter(
    (reminder) => !shown[reminder.key],
  );
  if (reminders.length === 0) return reminders;

  const recent = Object.entries(shown).filter(
    ([, shownAt]) => now - shownAt < REMINDER_MEMORY_MS,
  );
  StorageService.setLocal("SHOWN_REMINDERS", {
    ...Object.fromEntries(recent),
    ...Object.fromEntries(reminders.map((reminder) => [reminder.key, now])),
  });
  return reminders;
}

/**
 * Checks the tasks every minute and shows each reminder once: in the browser
 * when notifications are allowed, in the app otherwise.
 *
 * @param enabled - Whether a user is signed in
 */
export function useTaskNotifications(enabled: boolean) {
  const { infoMessage } = useAppToast();

  useEffect(() => {
    if (!enabled) return;

    const checkTasks = () => {
      const reminders = takeNewReminders(Date.now());
      if (reminders.length === 0) return;

      void playNotificationSound("task");
      reminders.forEach(async ({ taskId, title, body }) => {
        const shown = await showBrowserNotification(title, {
          body,
          icon: "/icon-192.png",
          badge: "/icon-192.png",
          tag: taskId,
        });
        if (!shown) infoMessage(body, title);
      });
    };

    checkTasks();
    const interval = setInterval(checkTasks, TIME_MS.MINUTE);
    return () => clearInterval(interval);
  }, [enabled, infoMessage]);
}
