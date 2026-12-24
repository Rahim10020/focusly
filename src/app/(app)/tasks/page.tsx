/**
 * @fileoverview Tasks management page for the Focusly application.
 * Provides a full-featured task list with quick add, sorting, filtering,
 * and all task management operations.
 * @module app/tasks/page
 */

"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useSession } from "@/hooks/useAuth";
import Card, { CardHeader, CardTitle, CardContent } from "@/components/ui/Card";
import TasksView from "@/app/(app)/tasks/_components/views/TasksView";
import QuickAddTask from "@/app/(app)/tasks/_components/forms/QuickAddTask";
import Button from "@/components/ui/Button";
import TaskViewModal from "@/app/(app)/tasks/_components/modals/TaskViewModal";
import {
  useStatsContext,
  useTasksContext,
} from "@/components/providers/AppDataProvider";
import { useTags } from "@/hooks/useTags";
import { useAchievements } from "@/hooks/useAchievements";
import { Task } from "@/types";
import AchievementNotification from "@/app/(app)/home/_components/achievements/AchievementNotification";
import PomodoroBar from "@/app/(app)/home/_components/pomodoro/PomodoroBar";
import { useStartOnTask } from "@/app/(app)/home/_components/pomodoro/PomodoroProvider";
import { ROUTES } from "@/constants";
import { MyLoader } from "@/components/shared/MyLoader";
import { AddPlusIcon } from "@/components/shared/icons";

export default function TasksPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-background flex items-center justify-center">
          <MyLoader label="Loading" />
        </div>
      }
    >
      <TasksPageContent />
    </Suspense>
  );
}

function TasksPageContent() {
  // ?added=ID highlights a task made on another page, ?edit=ID opens it
  const searchParams = useSearchParams();
  const addedTaskId = searchParams.get("added");
  const editTaskId = searchParams.get("edit");
  const router = useRouter();
  const { status } = useSession();
  const [editingTaskId, setEditingTaskId] = useState<string | null>(editTaskId);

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

  const startOnTask = useStartOnTask();
  const { tags } = useTags();
  const { sessions } = useStatsContext();
  const { announcedAchievement, dismissAnnouncement } = useAchievements({
    sessions,
    tasks,
  });

  // Task handlers
  const handleQuickAddTask = (title: string) => addTask({ title });

  const handleCreateTask = () => {
    router.push(ROUTES.CREATE_TASK);
  };

  const handleEditTask = (task: Task) => {
    setEditingTaskId(task.id);
  };

  // Always read from the list, so that ticked subtasks show up in the modal
  const editingTask = tasks.find((task) => task.id === editingTaskId);

  const closeEditModal = () => {
    setEditingTaskId(null);
    // Otherwise the modal would open again on reload
    if (editTaskId) router.replace(ROUTES.TASKS);
  };

  useEffect(() => {
    if (status === "unauthenticated") {
      router.replace(ROUTES.SIGN_IN);
    }
  }, [status, router]);

  if (status === "unauthenticated") {
    return null;
  }

  if (status === "loading") {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <MyLoader label="Loading" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="mb-8">
        <h1 className="text-4xl font-bold mb-2">My Tasks</h1>
        <p className="text-muted-foreground text-lg font-normal">
          Manage and track all your tasks in one place.
        </p>
      </div>

      <div className="sticky top-18 z-30">
        <PomodoroBar />
      </div>

      {/* Tasks Section - Full Width */}
      <Card variant="default">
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
              tasks={tasks}
              activeTaskId={activeTaskId}
              tags={tags}
              loading={loading}
              error={error}
              lastAddedTaskId={lastAddedTaskId ?? addedTaskId}
              onToggle={toggleTask}
              onDelete={deleteTask}
              onSelectTask={setActiveTask}
              onUpdate={updateTask}
              onAddSubTask={addSubTask}
              onToggleSubTask={toggleSubTask}
              onDeleteSubTask={deleteSubTask}
              onReorder={reorderTasks}
              onEditTask={handleEditTask}
              onStartFocus={startOnTask}
            />
          </div>
        </CardContent>
      </Card>

      {/* Task Edit Modal */}
      {editingTask && (
        <TaskViewModal
          key={editingTask.id}
          task={editingTask}
          onClose={closeEditModal}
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

      {/* Achievement Notifications */}
      {announcedAchievement && (
        <AchievementNotification
          key={announcedAchievement.id}
          achievement={announcedAchievement}
          onClose={dismissAnnouncement}
        />
      )}
    </div>
  );
}
