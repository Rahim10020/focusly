/**
 * @fileoverview QuickAddTask component for rapid task creation.
 * Provides a minimal interface for quickly adding tasks with just a title.
 * Supports keyboard shortcuts for efficient workflow.
 */

"use client";

import { useEffect, useState, KeyboardEvent } from "react";
import Button from "@/components/ui/Button";
import { AddPlusIcon } from "@/components/shared/icons";
import { isShortcut } from "@/lib/utils/keyboard";

/**
 * Props for the QuickAddTask component.
 */
interface QuickAddTaskProps {
  /** Resolves to null when the task could not be saved */
  onAdd: (title: string) => Promise<string | null>;
  /** Custom placeholder text for the input */
  placeholder?: string;
  /** Key that opens the field from anywhere on the page */
  shortcut?: string;
}

/**
 * QuickAddTask component provides a streamlined interface for rapid task creation.
 * Features an expandable input that appears when clicked, with keyboard shortcuts
 * for saving (Enter) and canceling (Escape). Ideal for quick task capture.
 */
export default function QuickAddTask({
  onAdd,
  placeholder = "Add a task...",
  shortcut,
}: QuickAddTaskProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const [value, setValue] = useState("");

  useEffect(() => {
    if (!shortcut) return;
    const openOnShortcut = (event: globalThis.KeyboardEvent) => {
      if (!isShortcut(event) || event.key.toLowerCase() !== shortcut) return;
      // Otherwise the letter would be typed in the field that opens
      event.preventDefault();
      setIsExpanded(true);
    };
    window.addEventListener("keydown", openOnShortcut);
    return () => window.removeEventListener("keydown", openOnShortcut);
  }, [shortcut]);

  const handleSubmit = async () => {
    const title = value.trim();
    if (!title) return;
    setValue("");
    setIsExpanded(false);

    if ((await onAdd(title)) !== null) return;
    // Not saved: give the title back, unless another one is being typed
    setValue((current) => current || title);
    setIsExpanded(true);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      handleSubmit();
    } else if (e.key === "Escape") {
      setValue("");
      setIsExpanded(false);
    }
  };

  const handleCancel = () => {
    setValue("");
    setIsExpanded(false);
  };

  if (!isExpanded) {
    return (
      <button
        onClick={() => setIsExpanded(true)}
        className="w-full group flex items-center gap-3 p-4 rounded-xl border-2 border-dashed border-border hover:border-primary/40 hover:bg-surface-subtle transition-all text-left cursor-pointer"
      >
        <div className="shrink-0 w-6 h-6 rounded-full border-2 border-muted-foreground/40 group-hover:border-primary/60 flex items-center justify-center transition-all">
          <AddPlusIcon
            size={16}
            className="text-text-subtle hover:text-primary"
          />
        </div>
        <span className="text-muted-foreground group-hover:text-foreground transition-colors font-medium">
          Quick task
        </span>
      </button>
    );
  }

  return (
    <div className="px-6 py-3 rounded-xl border-2 border-primary/30 bg-card shadow-md space-y-3 animate-scale-in">
      <input
        type="text"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        autoFocus
        className="w-full px-0 py-6 lg:py-2 bg-transparent text-foreground text-xl font-normal placeholder:text-muted-foreground focus:outline-none"
      />

      <div className="flex flex-col lg:flex-row items-start justify-between gap-6 lg:gap-3">
        <div className="hidden lg:flex items-center gap-2 text-xs text-muted-foreground">
          <kbd className="px-2 py-1 bg-muted rounded text-xs font-mono">
            Enter
          </kbd>
          <span>to save</span>
          <kbd className="px-2 py-1 bg-muted rounded text-xs font-mono ml-2">
            Esc
          </kbd>
          <span>to cancel</span>
        </div>

        <div className="flex items-center gap-6 lg:gap-2">
          <Button variant="ghost" size="sm" onClick={handleCancel}>
            Cancel
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={handleSubmit}
            disabled={!value.trim()}
          >
            Add Task
          </Button>
        </div>
      </div>
    </div>
  );
}
