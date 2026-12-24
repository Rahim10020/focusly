/**
 * @fileoverview Calendar page for the Focusly application.
 * Displays tasks in a monthly calendar view with task details modal
 * for viewing and editing tasks.
 */

"use client";

import { useEffect, useState } from "react";
import { endOfDay } from "date-fns";
import { useRouter } from "next/navigation";
import { useSession } from "@/hooks/useAuth";
import dynamic from "next/dynamic";
import { useTasksContext } from "@/components/providers/AppDataProvider";
import TaskViewModal from "@/app/(app)/tasks/_components/modals/TaskViewModal";
import { MyLoader } from "@/components/shared/MyLoader";
import { ROUTES } from "@/constants";

// Lazy load CalendarView for better performance
const CalendarView = dynamic(
  () => import("@/app/(app)/calendar/_components/CalendarView"),
  {
    ssr: false,
    loading: () => (
      <div className="flex items-center justify-center py-12">
        <MyLoader label="Loading" />
      </div>
    ),
  },
);

export default function CalendarPage() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const {
    tasks,
    updateTask,
    addSubTask,
    toggleSubTask,
    deleteSubTask,
    addTask,
  } = useTasksContext();
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const selectedTask = tasks.find((task) => task.id === selectedTaskId);

  useEffect(() => {
    if (status === "unauthenticated") router.push(ROUTES.SIGN_IN);
  }, [status, router]);

  if (status === "loading") {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <MyLoader label="Loading Calendar" />
      </div>
    );
  }

  if (!session) {
    return null;
  }

  return (
    <div>
      {/* Page Header */}
      <div className="mb-8">
        <h1 className="text-4xl font-bold mb-2">Calendar</h1>
        <p className="text-muted-foreground text-lg font-normal">
          Visualize your tasks and schedule across the month
        </p>
      </div>

      <CalendarView
        tasks={tasks}
        onTaskClick={(task) => setSelectedTaskId(task.id)}
        onCreateTask={async (title, date) => {
          const taskId = await addTask({
            title,
            dueDate: endOfDay(date).getTime(),
            scheduling: { startDate: date.getTime() },
          });
          return taskId !== null;
        }}
      />

      {selectedTask && (
        <TaskViewModal
          key={selectedTask.id}
          task={selectedTask}
          onClose={() => setSelectedTaskId(null)}
          onUpdate={(updates) => updateTask(selectedTask.id, updates)}
          onAddSubTask={(title) => addSubTask(selectedTask.id, title)}
          onToggleSubTask={(subTaskId) =>
            toggleSubTask(selectedTask.id, subTaskId)
          }
          onDeleteSubTask={(subTaskId) =>
            deleteSubTask(selectedTask.id, subTaskId)
          }
        />
      )}
    </div>
  );
}
