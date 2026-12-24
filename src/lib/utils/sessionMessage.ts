/**
 * @fileoverview Words that announce the end of a session, on the card in the
 * app as in the browser notification.
 */

import type { PomodoroSession } from "@/types";
import { TIME_SECONDS } from "@/constants";

export type FinishedSession = Pick<PomodoroSession, "type" | "duration"> & {
  taskTitle?: string;
};

export function getSessionMessage({
  type,
  duration,
  taskTitle,
}: FinishedSession) {
  const minutes = Math.round(duration / TIME_SECONDS.MINUTE);

  if (type === "break") {
    return {
      label: "Break over",
      title: "Ready to focus again?",
      description: `Your ${minutes} min break is finished.`,
    };
  }
  return {
    label: "Focus session complete",
    title: "Time for a break",
    description: taskTitle
      ? `${minutes} min of focus on “${taskTitle}”`
      : `${minutes} min of focus done.`,
  };
}
