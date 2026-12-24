/**
 * @fileoverview Home page for authenticated users.
 */

"use client";

import { useEffect, useCallback, useState } from "react";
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
import {
  useStatsContext,
  useTasksContext,
} from "@/components/providers/AppDataProvider";
import { useAchievements } from "@/hooks/useAchievements";
import { useTags } from "@/hooks/useTags";
import { useNotificationsContext } from "@/components/providers/NotificationsProvider";
import { useSession } from "@/hooks/useAuth";
import { Task } from "@/types";
import { ROUTES } from "@/constants";
import { MyLoader } from "@/components/shared/MyLoader";
import { AddPlusIcon } from "@/components/shared/icons";

/** Tasks shown in each tab: the others open on demand */
const TASKS_PREVIEW_COUNT = 5;

export default function HomePage() {
  const router = useRouter();
  const { status } = useSession();
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);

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
    addSubTask,
    toggleSubTask,
    deleteSubTask,
    reorderTasks,
  } = useTasksContext();

  const { sessions } = useStatsContext();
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

  const editingTask = tasks.find((task) => task.id === editingTaskId);

  const pomodoroCardContent = (
    <>
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle>Pomodoro Timer</CardTitle>
          <TimerSettingsButton />
        </div>
      </CardHeader>
      <CardContent>
        <PomodoroTimer />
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
                <QuickAddTask onAdd={handleQuickAddTask} shortcut="n" />

                <TasksView
                  tasks={tasks}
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
                  previewCount={TASKS_PREVIEW_COUNT}
                />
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
