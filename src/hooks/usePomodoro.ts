/**
 * @fileoverview Pomodoro timer state management hook.
 * Provides complete timer functionality including work sessions, breaks,
 * automatic session transitions, and cycle tracking for the Pomodoro technique.
 */
/* eslint-disable react-hooks/set-state-in-effect */

import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { TimerStatus, PomodoroSession } from "@/types";
import { TimerSettings } from "./useSettings";
import { logger } from "@/lib/logger";
import { STORAGE_KEYS, TIME_MS } from "@/constants";
import { createId } from "@/lib/utils/id";

/**
 * Configuration options for the usePomodoro hook.
 * @interface UsePomodoroOptions
 */
interface UsePomodoroOptions {
  /** Timer duration and behavior settings */
  settings: TimerSettings;
  /** Callback fired when any session (work or break) completes */
  onSessionComplete?: (session: PomodoroSession) => void;
  /** Callback fired specifically when a work session completes */
  onWorkComplete?: () => void;
  /** Callback fired specifically when a break session completes */
  onBreakComplete?: () => void;
  /** ID of the currently active task being worked on */
  activeTaskId?: string | null;
}

/**
 * Persisted state for the Pomodoro timer
 * Saved to localStorage to restore state after page refresh
 */
interface PersistedTimerState {
  timeLeft: number;
  status: TimerStatus;
  sessionType: "work" | "break";
  completedCycles: number;
  currentSessionStart: number | null;
  initialTimeLeft: number;
  /** When the running session ends, so that time away counts exactly once */
  endsAt?: number | null;
  savedAt: number;
}

const STORAGE_KEY = STORAGE_KEYS.POMODORO_STATE;

/** Seconds left before a timestamp, never negative */
const secondsUntil = (endsAt: number) =>
  Math.max(0, Math.ceil((endsAt - Date.now()) / TIME_MS.SECOND));

/**
 * Hook for managing Pomodoro timer state and controls.
 * Handles work sessions, short/long breaks, automatic transitions,
 * and tracks completed cycles.
 *
 * @param {UsePomodoroOptions} options - Configuration options for the timer
 * @returns {Object} Timer state and control functions
 * @returns {number} returns.timeLeft - Remaining time in seconds
 * @returns {number} returns.totalTime - Full length of the current session in seconds
 * @returns {TimerStatus} returns.status - Current timer status ('idle' | 'running' | 'paused')
 * @returns {'work' | 'break'} returns.sessionType - Type of current session
 * @returns {number} returns.completedCycles - Number of completed work/break cycles
 * @returns {Function} returns.start - Start or resume the timer
 * @returns {Function} returns.pause - Pause the timer
 * @returns {Function} returns.reset - Reset timer to initial state
 * @returns {Function} returns.skip - Skip the current session
 *
 * @example
 * const {
 *   timeLeft,
 *   status,
 *   sessionType,
 *   start,
 *   pause,
 *   reset
 * } = usePomodoro({
 *   settings: timerSettings,
 *   onWorkComplete: () => console.log('Work session done!'),
 *   activeTaskId: 'task-123'
 * });
 */
export function usePomodoro(options: UsePomodoroOptions) {
  const {
    settings,
    onSessionComplete,
    onWorkComplete,
    onBreakComplete,
    activeTaskId,
  } = options;

  // Load initial state from localStorage
  const loadPersistedState = (): Partial<PersistedTimerState> | null => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (!stored) return null;

      const state: PersistedTimerState = JSON.parse(stored);

      // Check if state is stale (older than 24 hours)
      const age = Date.now() - state.savedAt;
      if (age > TIME_MS.DAY) {
        logger.info("Pomodoro state is stale, clearing", { age });
        localStorage.removeItem(STORAGE_KEY);
        return null;
      }

      logger.info("Restoring pomodoro state from localStorage", {
        status: state.status,
        sessionType: state.sessionType,
        timeLeft: state.timeLeft,
      });

      return state;
    } catch (error) {
      logger.error("Error loading pomodoro state", error as Error);
      return null;
    }
  };

  const persistedState = useMemo(() => loadPersistedState(), []);

  // States saved by older versions have no endsAt: rebuild it from savedAt
  const restoredEndsAt =
    persistedState?.status === "running"
      ? (persistedState.endsAt ??
        persistedState.savedAt! + persistedState.timeLeft! * TIME_MS.SECOND)
      : null;

  const [timeLeft, setTimeLeft] = useState(() =>
    restoredEndsAt
      ? secondsUntil(restoredEndsAt)
      : (persistedState?.timeLeft ?? settings.workDuration),
  );
  const [status, setStatus] = useState<TimerStatus>(
    persistedState?.status ?? "idle",
  );
  const [sessionType, setSessionType] = useState<"work" | "break">(
    persistedState?.sessionType ?? "work",
  );
  const [completedCycles, setCompletedCycles] = useState(
    persistedState?.completedCycles ?? 0,
  );
  const [currentSessionStart, setCurrentSessionStart] = useState<number | null>(
    persistedState?.currentSessionStart ?? null,
  );
  const [initialTimeLeft, setInitialTimeLeft] = useState(
    persistedState?.initialTimeLeft ?? settings.workDuration,
  );
  const [endsAt, setEndsAt] = useState<number | null>(restoredEndsAt);
  // Only a session that ended by itself may start the next one
  const [canAutoStart, setCanAutoStart] = useState(false);
  const completedEndsAtRef = useRef<number | null>(null);

  const getBreakDuration = useCallback(
    (cycles: number) =>
      cycles > 0 && cycles % settings.cyclesBeforeLongBreak === 0
        ? settings.longBreakDuration
        : settings.shortBreakDuration,
    [
      settings.cyclesBeforeLongBreak,
      settings.longBreakDuration,
      settings.shortBreakDuration,
    ],
  );

  // Save state to localStorage whenever it changes
  useEffect(() => {
    try {
      const state: PersistedTimerState = {
        timeLeft,
        status,
        sessionType,
        completedCycles,
        currentSessionStart,
        initialTimeLeft,
        endsAt,
        savedAt: Date.now(),
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (error) {
      logger.error("Error saving pomodoro state", error as Error);
    }
  }, [
    timeLeft,
    status,
    sessionType,
    completedCycles,
    currentSessionStart,
    initialTimeLeft,
    endsAt,
  ]);

  /** Prepare the session that follows, without starting it */
  const goToNextSession = useCallback(
    (cycles: number) => {
      const nextType = sessionType === "work" ? "break" : "work";
      const duration =
        nextType === "break" ? getBreakDuration(cycles) : settings.workDuration;
      setStatus("idle");
      setEndsAt(null);
      setCurrentSessionStart(null);
      setSessionType(nextType);
      setTimeLeft(duration);
      setInitialTimeLeft(duration);
    },
    [sessionType, getBreakDuration, settings.workDuration],
  );

  const handleSessionComplete = useCallback(
    (completedAt: number) => {
      const session: PomodoroSession = {
        id: createId(),
        type: sessionType,
        duration: initialTimeLeft,
        completed: true,
        startedAt: currentSessionStart || completedAt,
        completedAt,
        taskId: activeTaskId || undefined,
      };

      onSessionComplete?.(session);

      // Call specific callbacks
      if (sessionType === "work") {
        onWorkComplete?.();
      } else {
        onBreakComplete?.();
      }

      const cycles =
        sessionType === "work" ? completedCycles + 1 : completedCycles;
      setCompletedCycles(cycles);
      setCanAutoStart(true);
      goToNextSession(cycles);
    },
    [
      sessionType,
      initialTimeLeft,
      currentSessionStart,
      activeTaskId,
      onSessionComplete,
      onWorkComplete,
      onBreakComplete,
      completedCycles,
      goToNextSession,
    ],
  );

  // Update timeLeft when settings change and timer is idle
  useEffect(() => {
    if (status === "idle") {
      const duration =
        sessionType === "work"
          ? settings.workDuration
          : getBreakDuration(completedCycles);
      setTimeLeft(duration);
      setInitialTimeLeft(duration);
    }
  }, [
    settings.workDuration,
    getBreakDuration,
    status,
    sessionType,
    completedCycles,
  ]);

  // The remaining time is always read from the clock: browsers slow timers
  // down in background tabs, so counting ticks would drift.
  useEffect(() => {
    if (status !== "running" || !endsAt) return;

    const update = () => setTimeLeft(secondsUntil(endsAt));
    update();
    const interval = setInterval(update, TIME_MS.SECOND);
    document.addEventListener("visibilitychange", update);

    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", update);
    };
  }, [status, endsAt]);

  useEffect(() => {
    if (status !== "running" || !endsAt || timeLeft > 0) return;
    // timeLeft can still hold the value of the previous session
    if (secondsUntil(endsAt) > 0) return;
    if (completedEndsAtRef.current === endsAt) return;
    completedEndsAtRef.current = endsAt;
    handleSessionComplete(endsAt);
  }, [status, timeLeft, endsAt, handleSessionComplete]);

  const start = useCallback(() => {
    const now = Date.now();
    setCanAutoStart(false);
    setCurrentSessionStart((prev) => prev ?? now);
    setEndsAt(now + timeLeft * TIME_MS.SECOND);
    setStatus("running");
  }, [timeLeft]);

  // Auto-start breaks and pomodoros
  const shouldAutoStart =
    canAutoStart &&
    status === "idle" &&
    (sessionType === "break"
      ? settings.autoStartBreaks
      : settings.autoStartPomodoros);

  useEffect(() => {
    if (!shouldAutoStart) return;
    const timeoutId = setTimeout(start, TIME_MS.SECOND);
    return () => clearTimeout(timeoutId);
  }, [shouldAutoStart, start]);

  const pause = useCallback(() => {
    if (endsAt) setTimeLeft(secondsUntil(endsAt));
    setEndsAt(null);
    setStatus("paused");
  }, [endsAt]);

  const reset = useCallback(() => {
    setStatus("idle");
    setEndsAt(null);
    setCanAutoStart(false);
    setSessionType("work");
    setTimeLeft(settings.workDuration);
    setInitialTimeLeft(settings.workDuration);
    setCurrentSessionStart(null);
    // Clear persisted state
    try {
      localStorage.removeItem(STORAGE_KEY);
      logger.info("Pomodoro state cleared from localStorage");
    } catch (error) {
      logger.error("Error clearing pomodoro state", error as Error);
    }
  }, [settings.workDuration]);

  // A skipped session is not a finished one: it is neither saved nor counted
  const skip = useCallback(() => {
    setCanAutoStart(false);
    goToNextSession(completedCycles);
  }, [goToNextSession, completedCycles]);

  return {
    timeLeft,
    totalTime: initialTimeLeft,
    status,
    sessionType,
    completedCycles,
    start,
    pause,
    reset,
    skip,
  };
}
