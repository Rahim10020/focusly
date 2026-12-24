"use client";

import Card from "@/components/ui/Card";
import { DateTimeService } from "@/lib/domain/services/DateTimeService";
import { usePomodoroContext } from "./PomodoroProvider";
import TimerControls from "./TimerControls";

/** The app's timer on one line, above a list that stays in view */
export default function PomodoroBar() {
  const {
    timeLeft,
    status,
    sessionType,
    activeTask,
    start,
    pause,
    reset,
    skip,
  } = usePomodoroContext();

  return (
    <Card
      variant="special"
      className="rounded-2xl border border-border bg-card p-4 shadow-md"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="flex min-w-0 flex-1 items-center gap-4">
          <span className="text-3xl font-bold text-foreground font-mono">
            {DateTimeService.formatTime(timeLeft)}
          </span>
          <div className="min-w-0">
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
              {sessionType === "work" ? "Focus Time" : "Break Time"}
            </p>
            <p className="truncate text-sm font-medium text-primary">
              {activeTask ? `🍅 ${activeTask.title}` : "No active task"}
            </p>
          </div>
        </div>
        <TimerControls
          size="sm"
          status={status}
          onStart={start}
          onPause={pause}
          onReset={reset}
          onSkip={skip}
        />
      </div>
    </Card>
  );
}
