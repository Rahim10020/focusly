"use client";

/**
 * @fileoverview Pomodoro timer of the whole app.
 * It keeps running on every page: the end of a session is recorded and
 * announced wherever the user is. The Home and Tasks pages only display it.
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  useStatsContext,
  useTasksContext,
} from "@/components/providers/AppDataProvider";
import { useNotificationsContext } from "@/components/providers/NotificationsProvider";
import { usePomodoro } from "@/hooks/usePomodoro";
import { useSettings } from "@/hooks/useSettings";
import { useSound } from "@/hooks/useSound";
import {
  isAppInFront,
  showBrowserNotification,
} from "@/lib/utils/browserNotification";
import {
  getSessionMessage,
  type FinishedSession,
} from "@/lib/utils/sessionMessage";
import { canFocusOn } from "@/lib/domain/services/TaskService";
import type { PomodoroSession, Task } from "@/types";
import SessionNotification from "./SessionNotification";
import TaskSelectionModal from "./TaskSelectionModal";

type PomodoroContextType = Pick<
  ReturnType<typeof usePomodoro>,
  | "timeLeft"
  | "totalTime"
  | "status"
  | "sessionType"
  | "completedCycles"
  | "reset"
  | "skip"
> & {
  /** Starts or resumes; asks for a task first when there is none */
  start: () => void;
  pause: () => void;
  activeTask: Task | undefined;
  cyclesBeforeLongBreak: number;
};

const PomodoroContext = createContext<PomodoroContextType | null>(null);

/**
 * Apart from the timer, which changes every second: a list of tasks must not
 * be drawn again each time.
 */
const StartOnTaskContext = createContext<
  ((taskId: string) => void) | undefined
>(undefined);

export function PomodoroProvider({ children }: { children: React.ReactNode }) {
  const {
    tasks,
    activeTaskId,
    loading: tasksLoading,
    setActiveTask,
    incrementPomodoro,
  } = useTasksContext();
  const { addSession, loading: statsLoading } = useStatsContext();
  const [isTaskSelectionOpen, setIsTaskSelectionOpen] = useState(false);
  const [finishedSession, setFinishedSession] =
    useState<FinishedSession | null>(null);
  const pendingStartTaskIdRef = useRef<string | null>(null);

  const { settings } = useSettings();
  const { playWorkStart, playWorkPause, playWorkComplete, playBreakComplete } =
    useSound();
  const { permission, requestPermission } = useNotificationsContext();

  const activeTask = useMemo(
    () => tasks.find((task) => task.id === activeTaskId),
    [tasks, activeTaskId],
  );
  const hasValidActiveTask = Boolean(activeTask && canFocusOn(activeTask));
  const pomodoroSettings = useMemo(
    () => ({
      ...settings,
      autoStartPomodoros: settings.autoStartPomodoros && hasValidActiveTask,
    }),
    [settings, hasValidActiveTask],
  );

  /** On the page, and through the system when the user is somewhere else */
  const announceSession = (session: PomodoroSession) => {
    const finished: FinishedSession = {
      type: session.type,
      duration: session.duration,
      taskTitle: tasks.find((task) => task.id === session.taskId)?.title,
    };
    setFinishedSession(finished);
    if (isAppInFront()) return;
    const { title, description } = getSessionMessage(finished);
    void showBrowserNotification(title, {
      body: description,
      tag: "pomodoro-session",
    });
  };

  const {
    timeLeft,
    totalTime,
    status,
    sessionType,
    completedCycles,
    start,
    startFocus,
    pause,
    reset,
    skip,
  } = usePomodoro({
    settings: pomodoroSettings,
    activeTaskId,
    // An answer still on its way would replace what is saved meanwhile
    canRecord: !tasksLoading && !statsLoading,
    onSessionComplete: (session) => {
      void addSession(session);
      announceSession(session);
    },
    onWorkComplete: () => {
      playWorkComplete();

      // Incrémenter le pomodoro de la tâche active
      if (activeTaskId) void incrementPomodoro(activeTaskId);
    },
    onBreakComplete: playBreakComplete,
  });

  const startWithFeedback = useCallback(
    (startSession: () => void) => {
      // Ask for notifications permission when starting for the first time.
      if (permission === "default") {
        requestPermission();
      }
      playWorkStart();
      startSession();
    },
    [permission, playWorkStart, requestPermission],
  );

  const handleStart = useCallback(() => {
    setFinishedSession(null);
    if (status === "idle" && sessionType === "work" && !hasValidActiveTask) {
      setIsTaskSelectionOpen(true);
      return;
    }

    startWithFeedback(start);
  }, [hasValidActiveTask, sessionType, start, startWithFeedback, status]);

  const handlePause = useCallback(() => {
    playWorkPause();
    pause();
  }, [playWorkPause, pause]);

  const handleTaskSelectionClose = useCallback(() => {
    pendingStartTaskIdRef.current = null;
    setIsTaskSelectionOpen(false);
  }, []);

  const handleTaskSelected = useCallback(
    (taskId: string) => {
      pendingStartTaskIdRef.current = taskId;
      setActiveTask(taskId);
      setIsTaskSelectionOpen(false);
    },
    [setActiveTask],
  );

  // Another task cannot take over a focus session that has already begun
  const isFocusing = status !== "idle" && sessionType === "work";

  const startOnTask = useCallback(
    (taskId: string) => {
      setFinishedSession(null);
      if (taskId === activeTaskId && hasValidActiveTask) {
        startWithFeedback(startFocus);
        return;
      }
      pendingStartTaskIdRef.current = taskId;
      setActiveTask(taskId);
    },
    [
      activeTaskId,
      hasValidActiveTask,
      setActiveTask,
      startFocus,
      startWithFeedback,
    ],
  );

  useEffect(() => {
    const pendingTaskId = pendingStartTaskIdRef.current;

    if (!pendingTaskId) {
      return;
    }

    if (activeTaskId !== pendingTaskId) {
      return;
    }

    if (isFocusing || !hasValidActiveTask) {
      return;
    }

    pendingStartTaskIdRef.current = null;
    startWithFeedback(startFocus);
  }, [
    activeTaskId,
    hasValidActiveTask,
    isFocusing,
    startFocus,
    startWithFeedback,
  ]);

  const closeNotification = useCallback(() => setFinishedSession(null), []);

  // The next session waits for the user, unless the settings start it
  const startsByItself =
    status !== "idle" ||
    (sessionType === "break"
      ? pomodoroSettings.autoStartBreaks
      : pomodoroSettings.autoStartPomodoros);

  return (
    <PomodoroContext.Provider
      value={{
        timeLeft,
        totalTime,
        status,
        sessionType,
        completedCycles,
        start: handleStart,
        pause: handlePause,
        reset,
        skip,
        activeTask,
        cyclesBeforeLongBreak: settings.cyclesBeforeLongBreak,
      }}
    >
      <StartOnTaskContext.Provider
        value={isFocusing ? undefined : startOnTask}
      >
        {children}
      </StartOnTaskContext.Provider>

      {/* Not after a skip or a reset: what it offers would be out of date */}
      {finishedSession && finishedSession.type !== sessionType && (
        <SessionNotification
          session={finishedSession}
          action={
            startsByItself
              ? undefined
              : {
                  label:
                    sessionType === "break"
                      ? `Start ${Math.round(totalTime / 60)} min break`
                      : "Start focus",
                  onClick: handleStart,
                }
          }
          onClose={closeNotification}
        />
      )}

      {isTaskSelectionOpen && (
        <TaskSelectionModal
          isOpen={isTaskSelectionOpen}
          tasks={tasks}
          activeTaskId={hasValidActiveTask ? activeTaskId : null}
          onClose={handleTaskSelectionClose}
          onSelectTask={handleTaskSelected}
        />
      )}
    </PomodoroContext.Provider>
  );
}

/**
 * Starts a focus session on a task. Undefined while one is under way: it must
 * be finished, reset or skipped first.
 */
export function useStartOnTask() {
  return useContext(StartOnTaskContext);
}

export function usePomodoroContext() {
  const context = useContext(PomodoroContext);
  if (!context) {
    throw new Error("usePomodoroContext must be used within a PomodoroProvider.");
  }
  return context;
}
