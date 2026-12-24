/**
 * @fileoverview Pomodoro timer state management hook.
 * Provides complete timer functionality including work sessions, breaks,
 * automatic session transitions, and cycle tracking for the Pomodoro technique.
 */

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
  /** False while a finished session could not be saved yet: it waits */
  canRecord?: boolean;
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

/** What the tabs have in common: all but the moment it was saved */
const toComparable = (state: PersistedTimerState) =>
  JSON.stringify(
    Object.entries({ ...state, savedAt: 0 }).sort(([a], [b]) =>
      a.localeCompare(b),
    ),
  );

function readSavedState(): PersistedTimerState | null {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return stored ? JSON.parse(stored) : null;
  } catch (error) {
    logger.error("Error loading pomodoro state", error as Error);
    return null;
  }
}

/** Load initial state from localStorage */
function loadPersistedState(): PersistedTimerState | null {
  const state = readSavedState();
  if (!state) return null;

  // Check if state is stale (older than 24 hours). A running session is
  // kept: it ended while the user was away and still has to be recorded
  const age = Date.now() - state.savedAt;
  if (age > TIME_MS.DAY && state.status !== "running") {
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
}

/**
 * Two tabs run the same timer: only the first one to reach the end of a
 * session records and announces it.
 */
function claimSessionEnd(endsAt: number): boolean {
  try {
    const key = STORAGE_KEYS.LAST_SESSION_END;
    if (localStorage.getItem(key) === String(endsAt)) return false;
    localStorage.setItem(key, String(endsAt));
  } catch (error) {
    logger.error("Error claiming the end of a session", error as Error);
  }
  return true;
}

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
 * @returns {Function} returns.startFocus - Start a whole focus session, ending a break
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
    canRecord = true,
  } = options;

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

  // While running, the time left follows from endsAt: saving it every second
  // would overwrite what another tab has just changed
  const savedTimeLeft =
    status === "running" && endsAt ? initialTimeLeft : timeLeft;
  const followedStateRef = useRef<string | null>(null);

  // Save state to localStorage whenever it changes
  useEffect(() => {
    try {
      const state: PersistedTimerState = {
        timeLeft: savedTimeLeft,
        status,
        sessionType,
        completedCycles,
        currentSessionStart,
        initialTimeLeft,
        endsAt,
        savedAt: Date.now(),
      };
      // It comes from another tab: sending it back could undo its next change
      if (followedStateRef.current === toComparable(state)) return;
      followedStateRef.current = null;
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (error) {
      logger.error("Error saving pomodoro state", error as Error);
    }
  }, [
    savedTimeLeft,
    status,
    sessionType,
    completedCycles,
    currentSessionStart,
    initialTimeLeft,
    endsAt,
  ]);

  /** Take over the state that another tab saved */
  const followSavedState = useCallback(() => {
    const state = readSavedState();
    if (!state) return;
    followedStateRef.current = toComparable(state);
    if (state.status !== "idle") setCanAutoStart(false);
    setStatus(state.status);
    setSessionType(state.sessionType);
    setCompletedCycles(state.completedCycles);
    setCurrentSessionStart(state.currentSessionStart);
    setInitialTimeLeft(state.initialTimeLeft);
    setEndsAt(state.endsAt ?? null);
    setTimeLeft(state.endsAt ? secondsUntil(state.endsAt) : state.timeLeft);
  }, []);

  // Follow a start, a pause, a reset or a skip made in another tab
  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY) followSavedState();
    };
    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, [followSavedState]);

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
      const cycles =
        sessionType === "work" ? completedCycles + 1 : completedCycles;
      setCompletedCycles(cycles);
      goToNextSession(cycles);
      if (!claimSessionEnd(completedAt)) return;

      setCanAutoStart(true);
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
    if (!canRecord) return;
    if (status !== "running" || !endsAt || timeLeft > 0) return;
    // timeLeft can still hold the value of the previous session
    if (secondsUntil(endsAt) > 0) return;
    if (completedEndsAtRef.current === endsAt) return;
    completedEndsAtRef.current = endsAt;
    // This tab was asleep while another one went on with the timer
    const saved = readSavedState();
    if (saved && saved.endsAt !== undefined && saved.endsAt !== endsAt) {
      followSavedState();
      return;
    }
    handleSessionComplete(endsAt);
  }, [
    canRecord,
    status,
    timeLeft,
    endsAt,
    handleSessionComplete,
    followSavedState,
  ]);

  const start = useCallback(() => {
    const now = Date.now();
    setCanAutoStart(false);
    setCurrentSessionStart((prev) => prev ?? now);
    setEndsAt(now + timeLeft * TIME_MS.SECOND);
    setStatus("running");
  }, [timeLeft]);

  /** Start a whole focus session now, even while a break waits or runs */
  const startFocus = useCallback(() => {
    const now = Date.now();
    setCanAutoStart(false);
    setSessionType("work");
    setTimeLeft(settings.workDuration);
    setInitialTimeLeft(settings.workDuration);
    setCurrentSessionStart(now);
    setEndsAt(now + settings.workDuration * TIME_MS.SECOND);
    setStatus("running");
  }, [settings.workDuration]);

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
    startFocus,
    pause,
    reset,
    skip,
  };
}
