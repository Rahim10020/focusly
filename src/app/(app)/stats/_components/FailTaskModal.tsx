"use client";

import { useState } from "react";
import { Task } from "@/types";
import { DateTimeService } from "@/lib/domain/services/DateTimeService";
import { useAppToast } from "@/hooks/useAppToast";

interface FailTaskModalProps {
  task: Task;
  isOpen: boolean;
  initialAction?: Action;
  onClose: () => void;
  onConfirm: (updates: Partial<Task>) => void;
}

type Action = "fail" | "postpone" | "cancel";

export function FailTaskModal({
  task,
  isOpen,
  initialAction = "fail",
  onClose,
  onConfirm,
}: FailTaskModalProps) {
  const [action, setAction] = useState<Action>(initialAction);
  const [reason, setReason] = useState("");
  const [newDate, setNewDate] = useState("");
  const { validationError } = useAppToast();

  if (!isOpen) return null;

  const handleConfirm = () => {
    let updates: Partial<Task> = {};

    switch (action) {
      case "fail":
        updates = {
          failedAt: Date.now(),
          notes: reason || task.notes,
        };
        break;

      case "postpone":
        if (!newDate) {
          validationError("Please select a new date.", "Date required");
          return;
        }
        updates = {
          dueDate: DateTimeService.parseDateInput(newDate, "end"),
          failedAt: undefined,
        };
        break;

      case "cancel":
        updates = {
          status: "cancelled",
          failedAt: undefined,
          notes: (task.notes || "") + "\n[Cancelled]",
        };
        break;
    }

    onConfirm(updates);
    onClose();
    setReason("");
    setNewDate("");
    setAction(initialAction);
  };

  return (
    <div className="fixed inset-0 bg-overlay flex items-center justify-center z-50">
      <div className="bg-card rounded-lg p-6 max-w-md w-full mx-4 border border-border shadow-xl">
        <h2 className="text-xl font-semibold mb-2">
          What would you like to do with this task?
        </h2>
        <p className="text-sm text-muted-foreground mb-4">{task.title}</p>

        <div className="space-y-4">
          <div className="space-y-2">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="radio"
                value="fail"
                checked={action === "fail"}
                onChange={(e) => setAction(e.target.value as Action)}
                className="w-4 h-4"
              />
              <span>Mark as failed</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="radio"
                value="postpone"
                checked={action === "postpone"}
                onChange={(e) => setAction(e.target.value as Action)}
                className="w-4 h-4"
              />
              <span>Postpone to another date</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="radio"
                value="cancel"
                checked={action === "cancel"}
                onChange={(e) => setAction(e.target.value as Action)}
                className="w-4 h-4"
              />
              <span>Cancel permanently</span>
            </label>
          </div>

          {action === "fail" && (
            <div>
              <label
                htmlFor="reason"
                className="block text-sm font-medium mb-2"
              >
                Reason for failure (optional)
              </label>
              <textarea
                id="reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Ex: Lack of time, priorities changed..."
                className="w-full px-3 py-2 border border-border rounded-md bg-background text-foreground"
                rows={3}
              />
            </div>
          )}

          {action === "postpone" && (
            <div>
              <label
                htmlFor="newDate"
                className="block text-sm font-medium mb-2"
              >
                New due date
              </label>
              <input
                id="newDate"
                type="date"
                value={newDate}
                onChange={(e) => setNewDate(e.target.value)}
                className="w-full px-3 py-2 border border-border rounded-md bg-background text-foreground"
              />
            </div>
          )}

          <div className="flex justify-end gap-2 mt-6">
            <button
              onClick={onClose}
              className="px-4 py-2 border border-border rounded-md hover:bg-surface-hover"
            >
              Cancel
            </button>
            <button
              onClick={handleConfirm}
              className="px-4 py-2 bg-info text-white rounded-md hover:bg-info-light"
            >
              Confirm
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
