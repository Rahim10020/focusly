"use client";

import { useEffect } from "react";
import { useSession } from "@/hooks/useAuth";
import { useTaskNotifications } from "@/hooks/useTaskNotifications";
import { useNotificationsContext } from "@/components/providers/NotificationsProvider";

/**
 * Runs the task reminders on every page of the app. Renders nothing.
 */
export function TaskReminders() {
  const { status } = useSession();
  const { requestPermission } = useNotificationsContext();
  const isSignedIn = status === "authenticated";

  useEffect(() => {
    if (
      isSignedIn &&
      "Notification" in window &&
      Notification.permission === "default"
    ) {
      void requestPermission();
    }
  }, [isSignedIn, requestPermission]);

  useTaskNotifications(isSignedIn);

  return null;
}
