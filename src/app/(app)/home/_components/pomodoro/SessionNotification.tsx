/**
 * @fileoverview Card shown when a focus session or a break ends.
 */

"use client";

import { useEffect } from "react";
import Button from "@/components/ui/Button";
import { CheckIcon, CloseLgIcon, TimerIcon } from "@/components/shared/icons";
import { TOAST_DEFAULT_DURATION_MS } from "@/constants";
import {
  getSessionMessage,
  type FinishedSession,
} from "@/lib/utils/sessionMessage";

interface SessionNotificationProps {
  session: FinishedSession;
  /** Starts what comes next; left out when it starts by itself */
  action?: { label: string; onClick: () => void };
  onClose: () => void;
}

export default function SessionNotification({
  session,
  action,
  onClose,
}: SessionNotificationProps) {
  const isFocus = session.type === "work";
  const { label, title, description } = getSessionMessage(session);
  const isWaiting = Boolean(action);

  // Stays until answered, unless there is nothing to answer
  useEffect(() => {
    if (isWaiting) return;
    const timer = setTimeout(onClose, TOAST_DEFAULT_DURATION_MS);
    return () => clearTimeout(timer);
  }, [isWaiting, onClose]);

  return (
    <div
      role="status"
      className="fixed top-20 right-4 left-4 z-50 animate-slide-down sm:left-auto sm:w-96"
    >
      <div
        className={`bg-card border-2 rounded-lg shadow-lg p-5 ${isFocus ? "!border-primary" : "!border-success"}`}
      >
        <div className="flex items-start gap-4">
          <div
            className={`w-12 h-12 shrink-0 rounded-full flex items-center justify-center ${isFocus ? "bg-primary/10 text-primary" : "bg-success/10 text-success"}`}
          >
            {isFocus ? <CheckIcon size={24} /> : <TimerIcon size={24} />}
          </div>
          <div className="flex-1 min-w-0">
            <p
              className={`text-xs font-semibold uppercase tracking-wide mb-1 ${isFocus ? "text-primary" : "text-success"}`}
            >
              {label}
            </p>
            <h3 className="text-lg font-bold text-foreground">{title}</h3>
            <p className="text-sm text-muted-foreground mt-1 break-words">
              {description}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close notification"
            className="shrink-0 text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
          >
            <CloseLgIcon size={20} />
          </button>
        </div>

        {action && (
          <div className="flex justify-end gap-2 mt-4">
            <Button variant="ghost" size="sm" onClick={onClose}>
              Later
            </Button>
            <Button size="sm" onClick={action.onClick}>
              {action.label}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
