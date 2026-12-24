"use client";

import { useEffect } from "react";
import { DateTimeService } from "@/lib/domain/services/DateTimeService";
import { isShortcut } from "@/lib/utils/keyboard";
import { usePomodoroContext } from "./PomodoroProvider";
import TimerDisplay from "./TimerDisplay";
import TimerControls from "./TimerControls";
import ProgressRing from "./ProgressRing";
import SessionIndicator from "./SessionIndicator";

/**
 * Displays the app's timer, with its controls and keyboard shortcuts
 * (Space, R, S).
 */
export default function PomodoroTimer() {
  const {
    timeLeft,
    totalTime,
    status,
    sessionType,
    completedCycles,
    cyclesBeforeLongBreak,
    activeTask,
    start,
    pause,
    reset,
    skip,
  } = usePomodoroContext();

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (!isShortcut(event)) return;

      switch (event.key.toLowerCase()) {
        case " ":
          event.preventDefault();
          if (status === "running") pause();
          else start();
          break;
        case "r":
          reset();
          break;
        case "s":
          skip();
          break;
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [status, start, pause, reset, skip]);

  const progress = DateTimeService.getProgress(timeLeft, totalTime);

  return (
    <div className="flex flex-col items-center space-y-8">
      <div className="relative flex items-center justify-center">
        <ProgressRing
          progress={progress}
          size={260}
          strokeWidth={12}
          isActive={status === "running"}
        />
        <div className="absolute inset-0 flex items-center justify-center">
          <TimerDisplay timeLeft={timeLeft} sessionType={sessionType} />
        </div>
      </div>

      <SessionIndicator
        completedCycles={completedCycles}
        cyclesBeforeLongBreak={cyclesBeforeLongBreak}
      />

      {activeTask && status !== "idle" && (
        <div className="text-center px-4 py-2 bg-primary/10 rounded-full border border-primary/20">
          <span className="text-sm text-primary font-medium">
            🍅 {activeTask.title}
          </span>
        </div>
      )}

      <TimerControls
        status={status}
        onStart={start}
        onPause={pause}
        onReset={reset}
        onSkip={skip}
      />
    </div>
  );
}
