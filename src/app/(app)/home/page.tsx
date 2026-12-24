/**
 * @fileoverview Home page for authenticated users.
 */

"use client";

import { useRef, useEffect, useMemo, useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import Card, { CardHeader, CardTitle, CardContent } from "@/components/ui/Card";
import Button from "@/components/ui/Button";
import TasksView from "@/app/(app)/tasks/_components/views/TasksView";
import QuickAddTask from "@/app/(app)/tasks/_components/forms/QuickAddTask";
import TaskViewModal from "@/app/(app)/tasks/_components/modals/TaskViewModal";
import PomodoroTimer from "@/app/(app)/home/_components/pomodoro/PomodoroTimer";
import AchievementNotification from "@/app/(app)/home/_components/achievements/AchievementNotification";
import { HomeNotifications } from "@/app/(app)/home/_components/HomeNotifications";
import { TimerSettingsButton } from "@/app/(app)/home/_components/TimerSettingsButton";
import { useTasks } from "@/hooks/useTasks";
import { useStats } from "@/hooks/useStats";
import { useAchievements } from "@/hooks/useAchievements";
import { useTags } from "@/hooks/useTags";
import { useNotificationsContext } from "@/components/providers/NotificationsProvider";
import { useSession } from "@/hooks/useAuth";
import { Task } from "@/types";
import { getAllImminentTasks } from "@/lib/utils/taskUtils";
import { ROUTES } from "@/constants";
import { MyLoader } from "@/components/shared/MyLoader";
import { AddPlusIcon } from "@/components/shared/icons";

export default function HomePage() {
  const router = useRouter();
  const { status } = useSession();
  const taskInputRef = useRef<HTMLInputElement>(null);
  const [showAllUpcomingTasks, setShowAllUpcomingTasks] = useState(false);
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [timerRef, setTimerRef] = useState<{
    start: () => void;
    pause: () => void;
    reset: () => void;
    skip: () => void;
    status: "idle" | "running" | "paused";
  } | null>(null);

  const {
    tasks,
    activeTaskId,
    loading,
    error,
    lastAddedTaskId,
    addTask,
    updateTask,
    toggleTask,
    deleteTask,
    setActiveTask,
    incrementPomodoro,
    addSubTask,
    toggleSubTask,
    deleteSubTask,
    reorderTasks,
  } = useTasks();

  const { addSession, sessions } = useStats();
  const { tags } = useTags();
  const { announcedAchievement, dismissAnnouncement } = useAchievements({
    sessions,
    tasks,
  });

  const { notifications } = useNotificationsContext();

  useEffect(() => {
    if (status === "unauthenticated") {
      router.replace(ROUTES.SIGN_IN);
    }
  }, [status, router]);

  // Task handlers
  const handleQuickAddTask = useCallback(
    (title: string) => {
      addTask({ title });
    },
    [addTask],
  );

  const handleCreateTask = useCallback(() => {
    router.push(ROUTES.CREATE_TASK);
  }, [router]);

  const handleEditTask = useCallback(
    (task: Task) => {
      setEditingTaskId(task.id);
    },
    [],
  );

  // Memoize expensive computations
  const allImminentTasks = useMemo(() => getAllImminentTasks(tasks), [tasks]);
  const displayedTasks = useMemo(
    () =>
      showAllUpcomingTasks
        ? allImminentTasks
        : // The task just added always shows, even past the first five
          allImminentTasks.filter(
            (task, index) => index < 5 || task.id === lastAddedTaskId,
          ),
    [allImminentTasks, showAllUpcomingTasks, lastAddedTaskId],
  );
  const editingTask = tasks.find((task) => task.id === editingTaskId);
  const hasMoreTasksThanDisplayed = allImminentTasks.length > 5;

  // Timer keyboard shortcuts (Space, R, S, N) — kept, but handled locally
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (
        target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.tagName === "SELECT" ||
        target.isContentEditable
      ) {
        return;
      }
      // Leave the browser its own shortcuts (Ctrl+R, Ctrl+S...)
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      // Space already presses the focused button
      if (event.key === " " && target.closest("button, a")) return;

      switch (event.key.toLowerCase()) {
        case " ":
          event.preventDefault();
          if (timerRef) {
            if (timerRef.status === "running") {
              timerRef.pause();
            } else {
              timerRef.start();
            }
          }
          break;
        case "r":
          if (timerRef) timerRef.reset();
          break;
        case "s":
          if (timerRef) timerRef.skip();
          break;
        case "n":
          taskInputRef.current?.focus();
          break;
        default:
          break;
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [timerRef]);

  const pomodoroCardContent = (
    <>
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle>Pomodoro Timer</CardTitle>
          <TimerSettingsButton />
        </div>
      </CardHeader>
      <CardContent>
        <PomodoroTimer
          activeTaskId={activeTaskId}
          tasks={tasks}
          onSelectTask={setActiveTask}
          onSessionComplete={addSession}
          onPomodoroComplete={incrementPomodoro}
          onTimerRefReady={setTimerRef}
        />
      </CardContent>
    </>
  );

  if (status === "loading") {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <MyLoader label="Loading" />
      </div>
    );
  }

  if (status === "unauthenticated") {
    return null;
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_420px]">
        <div className="space-y-6">
          <Card variant="elevated" className="rounded-bl-lg rounded-br-lg">
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle>Tasks</CardTitle>
                <Button
                  onClick={handleCreateTask}
                  size="md"
                  className="flex items-center"
                >
                  <AddPlusIcon />
                  New Task
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              <div className="space-y-12 mt-12 lg:mt-6">
                <QuickAddTask onAdd={handleQuickAddTask} />

                <TasksView
                  tasks={displayedTasks}
                  activeTaskId={activeTaskId}
                  tags={tags}
                  loading={loading}
                  error={error}
                  lastAddedTaskId={lastAddedTaskId}
                  onToggle={toggleTask}
                  onDelete={deleteTask}
                  onSelectTask={setActiveTask}
                  onUpdate={updateTask}
                  onAddSubTask={addSubTask}
                  onToggleSubTask={toggleSubTask}
                  onDeleteSubTask={deleteSubTask}
                  onReorder={reorderTasks}
                  onEditTask={handleEditTask}
                  showSortOptions={false}
                />
                {hasMoreTasksThanDisplayed && (
                  <div className="text-center">
                    <Button
                      variant="ghost"
                      onClick={() =>
                        setShowAllUpcomingTasks(!showAllUpcomingTasks)
                      }
                      className="text-sm"
                    >
                      {showAllUpcomingTasks
                        ? "View less"
                        : `View ${allImminentTasks.length - 5} more task${allImminentTasks.length - 5 > 1 ? "s" : ""}`}
                    </Button>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          {notifications.length > 0 && <HomeNotifications />}
        </div>

        <div className="self-start lg:sticky lg:top-24">
          <Card variant="elevated" className="rounded-bl-lg rounded-br-lg">
            {pomodoroCardContent}
          </Card>
        </div>
      </div>

      {/* Achievement Notifications */}
      {announcedAchievement && (
        <AchievementNotification
          key={announcedAchievement.id}
          achievement={announcedAchievement}
          onClose={dismissAnnouncement}
        />
      )}

      {/* Task Edit Modal */}
      {editingTask && (
        <TaskViewModal
          key={editingTask.id}
          task={editingTask}
          onClose={() => setEditingTaskId(null)}
          onUpdate={(updates) => updateTask(editingTask.id, updates)}
          onAddSubTask={(title) => addSubTask(editingTask.id, title)}
          onToggleSubTask={(subTaskId) =>
            toggleSubTask(editingTask.id, subTaskId)
          }
          onDeleteSubTask={(subTaskId) =>
            deleteSubTask(editingTask.id, subTaskId)
          }
        />
      )}
    </div>
  );
}
