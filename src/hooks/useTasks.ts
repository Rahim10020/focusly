/**
 * @fileoverview Refactored Tasks Hook
 * Consolidates all task management into a single hook.
 * Uses domain services for all business logic.
 */

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { useSession } from "@/hooks/useAuth";
import { Task, Priority } from "@/types";
import { StorageService } from "@/lib/domain/services/StorageService";
import {
  TaskService,
  CategorizedTasks,
  TaskStats,
} from "@/lib/domain/services";
import { canFocusOn } from "@/lib/domain/services/TaskService";
import { CreateTaskInput } from "@/types/task-input";
import { getSupabaseClientOrNull } from "@/lib/supabase/client";
import {
  mapTaskToDbInsert,
  mapDbTaskToTask,
  mapTaskUpdateToDb,
  mapSubTaskToDbInsert,
} from "@/lib/supabase/mappers";
import { RecurrenceService } from "@/lib/domain/services/RecurrenceService";
import { claimAccountStorage } from "@/lib/utils/accountStorage";
import { createId } from "@/lib/utils/id";
import { PendingWrites } from "@/lib/utils/pendingWrites";
import { retryWithBackoff } from "@/lib/utils/retry";
import { useAppToast } from "./useAppToast";

/**
 * Sends a task to the database. The `status` column comes with a migration:
 * as long as it is not applied, the task is saved without it.
 */
async function writeTask(
  payload: Record<string, any>,
  write: (payload: Record<string, any>) => PromiseLike<{ error: any }>,
) {
  const result = await retryWithBackoff(async () => write(payload));
  if (result.error?.code === "PGRST204" && "status" in payload) {
    const { status: _status, ...withoutStatus } = payload;
    return retryWithBackoff(async () => write(withoutStatus));
  }
  return result;
}

interface UseTasksReturn {
  // Tasks state
  tasks: Task[];
  activeTaskId: string | null;
  loading: boolean;
  error: string | null;
  lastAddedTaskId: string | null;

  // Task actions
  /** Resolves to the new task id, or null when it could not be saved */
  addTask: (input: CreateTaskInput) => Promise<string | null>;
  updateTask: (taskId: string, updates: Partial<Task>) => Promise<void>;
  deleteTask: (id: string) => Promise<void>;
  toggleTask: (id: string) => Promise<void>;
  incrementPomodoro: (id: string) => Promise<void>;
  setActiveTask: (id: string | null) => void;

  // SubTask actions
  addSubTask: (taskId: string, title: string) => Promise<void>;
  toggleSubTask: (taskId: string, subTaskId: string) => Promise<void>;
  deleteSubTask: (taskId: string, subTaskId: string) => Promise<void>;

  // Filters
  getActiveTasks: () => Task[];
  getCompletedTasks: () => Task[];
  getTasksByPriority: (priority: Priority) => Task[];
  getTasksByTag: (tagId: string) => Task[];
  getOverdueTasks: () => Task[];
  sortTasksByPriority: (tasksToSort: Task[]) => Task[];
  sortTasksByOrder: (tasksToSort: Task[]) => Task[];

  // Reorder & utilities
  reorderTasks: (
    sourceId: string,
    targetId: string,
    displayedIds?: string[],
  ) => Promise<void>;
  categorized: CategorizedTasks;
  stats: TaskStats;
  getTaskById: (id: string) => Task | undefined;
  /** Reads the tasks again, as when a page opens */
  refreshTasks: () => Promise<void>;
}

export function useTasks(): UseTasksReturn {
  const { data: session } = useSession();
  const { actionError } = useAppToast();

  // State
  const [tasks, setTasks] = useState<Task[]>(
    () => StorageService.getLocal("TASKS") || [],
  );

  const [activeTaskId, setActiveTaskId] = useState<string | null>(() =>
    StorageService.getLocal("ACTIVE_TASK"),
  );

  const [loading, setLoading] = useState(!session);
  const [error, setError] = useState<string | null>(null);
  const [lastAddedTaskId, setLastAddedTaskId] = useState<string | null>(null);

  // A slow answer must not replace the one of a newer request
  const latestLoadRef = useRef(0);
  const [pendingWrites] = useState(() => new PendingWrites());

  // Always-fresh mirror of tasks for rollback snapshots
  const tasksRef = useRef<Task[]>(tasks);
  useEffect(() => {
    tasksRef.current = tasks;
  }, [tasks]);

  // Initialize from localStorage on mount
  // A task that is over can never stay selectable as active: a stale
  // ACTIVE_TASK id pointing to a completed, cancelled or missing task is cleared.
  useEffect(() => {
    if (session?.user?.id) claimAccountStorage(session.user.id);

    const localTasks = StorageService.getLocal<Task[]>("TASKS");
    const localActiveId = StorageService.getLocal<string>("ACTIVE_TASK");
    setTasks(localTasks || []);
    if (localActiveId) {
      if (!localTasks && !session?.user?.id) {
        StorageService.removeLocal("ACTIVE_TASK");
        setActiveTaskId(null);
      } else if (localTasks) {
        const activeTask = localTasks.find((t) => t.id === localActiveId);
        if (!activeTask || !canFocusOn(activeTask)) {
          StorageService.removeLocal("ACTIVE_TASK");
          setActiveTaskId(null);
        } else {
          setActiveTaskId(localActiveId);
        }
      } else {
        setActiveTaskId(localActiveId);
      }
    } else {
      setActiveTaskId(null);
    }

    if (session?.user?.id) {
      loadFromSupabase();
    }
  }, [session?.user?.id]);

  // Persist to localStorage on change
  useEffect(() => {
    StorageService.setLocal("TASKS", tasks);
  }, [tasks]);

  useEffect(() => {
    if (activeTaskId) {
      StorageService.setLocal("ACTIVE_TASK", activeTaskId);
    } else {
      StorageService.removeLocal("ACTIVE_TASK");
    }
  }, [activeTaskId]);

  /**
   * Load tasks from Supabase (for authenticated users)
   */
  const loadFromSupabase = useCallback(async () => {
    if (!session?.user?.id) return;
    const supabaseClient = getSupabaseClientOrNull();
    if (!supabaseClient) return;

    const load = ++latestLoadRef.current;
    const isLatest = () => load === latestLoadRef.current;
    setLoading(true);
    setError(null);

    try {
      const { data, error: err } = await pendingWrites.read(() =>
        retryWithBackoff(async () => {
          return supabaseClient.rpc("get_tasks_with_subtasks", {
            p_user_id: session.user.id,
          });
        }),
      );

      if (err) throw err;
      if (data && isLatest()) {
        const mappedTasks = data.map((t) => mapDbTaskToTask(t));
        setTasks(mappedTasks);
        const storedActiveId =
          StorageService.getLocal<string>("ACTIVE_TASK");
        if (storedActiveId) {
          const activeTask = mappedTasks.find(
            (t) => t.id === storedActiveId,
          );
          if (!activeTask || !canFocusOn(activeTask)) {
            StorageService.removeLocal("ACTIVE_TASK");
            setActiveTaskId(null);
          }
        }
      }
    } catch (err) {
      console.error("Failed to load tasks from Supabase:", err);
      if (isLatest()) setError("Failed to load tasks");
    } finally {
      if (isLatest()) setLoading(false);
    }
  }, [session?.user?.id, pendingWrites]);

  /**
   * Save a new task and its subtasks (guests only keep it on the device)
   */
  const saveNewTask = useCallback(
    async (newTask: Task): Promise<boolean> => {
      if (!session?.user?.id) return true;
      const supabaseClient = getSupabaseClientOrNull();
      if (!supabaseClient) return true;

      try {
        const { error } = await writeTask(
          mapTaskToDbInsert(newTask, session.user.id),
          (payload) =>
            supabaseClient
              .from("tasks")
              .insert(payload as any)
              .select(),
        );
        if (error) throw error;

        // Persist subtask rows in the dedicated subtasks table
        if (newTask.subTasks && newTask.subTasks.length > 0) {
          const dbSubtasks = newTask.subTasks.map((st) =>
            mapSubTaskToDbInsert(st, newTask.id),
          );
          const { error: subError } = await retryWithBackoff(async () => {
            return supabaseClient.from("subtasks").insert(dbSubtasks as any);
          });
          if (subError) {
            // Do not leave half of the task in the database
            await supabaseClient
              .from("tasks")
              .delete()
              .eq("id", newTask.id)
              .eq("user_id", session.user.id);
            throw subError;
          }
        }
        return true;
      } catch (err) {
        console.error("Failed to save task:", err);
        return false;
      }
    },
    [session?.user?.id],
  );

  /**
   * Add a new task
   */
  const addTask = useCallback(
    async (input: CreateTaskInput) => {
      const createdAt = Date.now();
      const id = createId();
      const maxOrder =
        tasks.length > 0 ? Math.max(...tasks.map((t) => t.order || 0)) : 0;

      const newTask: Task = {
        id,
        title: input.title,
        completed: false,
        status: "todo",
        createdAt,
        pomodoroCount: 0,
        priority: input.priority,
        tags: input.tags || [],
        dueDate: input.dueDate,
        startDate: input.scheduling?.startDate,
        startTime: input.scheduling?.startTime,
        endTime: input.scheduling?.endTime,
        estimatedDuration: input.scheduling?.estimatedDuration,
        notes: input.notes,
        subTasks: (input.subTasks || []).map((subTask, index) => ({
          id: createId(),
          title: subTask.title,
          completed: subTask.completed,
          createdAt: createdAt + index,
        })),
        order: maxOrder + 1,
        subDomain: input.subDomain,
        isRecurring: input.isRecurring,
        recurrencePattern: input.recurrencePattern,
        recurrenceInterval: input.recurrenceInterval,
        recurrenceDaysOfWeek: input.recurrenceDaysOfWeek,
        recurrenceEndDate: input.recurrenceEndDate,
      };

      // Optimistic update
      setTasks((prev) => [...prev, newTask]);
      setLastAddedTaskId(newTask.id);

      const saved = await pendingWrites.track(saveNewTask(newTask));
      if (!saved) {
        // Rollback the optimistic update
        setTasks((prev) => prev.filter((t) => t.id !== newTask.id));
        actionError("Failed to save task");
        return null;
      }
      return newTask.id;
    },
    [tasks, saveNewTask, actionError, pendingWrites],
  );

  /**
   * Create the next occurrence of a recurring task that was just completed
   */
  const addNextOccurrence = useCallback(
    async (completedTask: Task) => {
      const alreadyCreated = tasksRef.current.some(
        (t) => t.parentRecurringTaskId === completedTask.id,
      );
      if (alreadyCreated) return;

      const nextTask = RecurrenceService.generateNextOccurrence(completedTask);
      if (!nextTask) return;

      // Kept in the ref right away so that a double click adds a single one
      tasksRef.current = [...tasksRef.current, nextTask];
      setTasks((prev) => [...prev, nextTask]);

      if (!(await pendingWrites.track(saveNewTask(nextTask)))) {
        setTasks((prev) => prev.filter((t) => t.id !== nextTask.id));
        actionError("Failed to create the next occurrence");
      }
    },
    [saveNewTask, actionError, pendingWrites],
  );

  /**
   * Update a task
   * Convertit les propriétés camelCase de l'app en snake_case pour Supabase
   */
  const updateTask = useCallback(
    async (taskId: string, updates: Partial<Task>) => {
      // Snapshot the previous state for rollback
      const previousTasks = tasksRef.current;

      // Keep `completed` and `status` in sync so list view (which filters
      // on `completed`) and board view (which groups by `status`) never diverge.
      const normalizedUpdates: Partial<Task> = { ...updates };
      if (normalizedUpdates.completed !== undefined && normalizedUpdates.status === undefined) {
        if (normalizedUpdates.completed) {
          normalizedUpdates.status = "done";
          if (normalizedUpdates.completedAt === undefined) {
            normalizedUpdates.completedAt = Date.now();
          }
        } else {
          const current = tasksRef.current.find((t) => t.id === taskId);
          if (!current || current.status === "done" || current.status === undefined) {
            normalizedUpdates.status = "todo";
          }
          if (normalizedUpdates.completedAt === undefined) {
            normalizedUpdates.completedAt = undefined;
          }
        }
      } else if (normalizedUpdates.status !== undefined && normalizedUpdates.completed === undefined) {
        if (normalizedUpdates.status === "done") {
          normalizedUpdates.completed = true;
          if (normalizedUpdates.completedAt === undefined) {
            normalizedUpdates.completedAt = Date.now();
          }
        } else {
          normalizedUpdates.completed = false;
          normalizedUpdates.completedAt = undefined;
        }
      }

      const taskBefore = previousTasks.find((t) => t.id === taskId);
      if (
        normalizedUpdates.completed &&
        taskBefore?.completed &&
        taskBefore.completedAt
      ) {
        // Completing a finished task again must not move the day it was done
        delete normalizedUpdates.completedAt;
      }
      const isNewlyCompleted =
        normalizedUpdates.completed === true && taskBefore?.completed === false;

      // Optimistic update
      setTasks((prev) =>
        prev.map((t) => (t.id === taskId ? { ...t, ...normalizedUpdates } : t)),
      );
      if (
        normalizedUpdates.completed ||
        normalizedUpdates.status === "cancelled"
      ) {
        // The timer must not keep counting for a task that is over
        setActiveTaskId((prev) => (prev === taskId ? null : prev));
      }

      if (session?.user?.id) {
        try {
          const supabaseClient = getSupabaseClientOrNull();
          if (!supabaseClient) return;
          // Mapper les propriétés vers le format de la base de données
          const dbUpdates = mapTaskUpdateToDb(normalizedUpdates);

          const { error } = await pendingWrites.track(
            writeTask(dbUpdates, (payload) =>
              supabaseClient
                .from("tasks")
                .update(payload)
                .eq("id", taskId)
                .eq("user_id", session.user.id),
            ),
          );
          if (error) {
            throw error;
          }
        } catch (err) {
          console.error("Failed to update task:", err);
          // Rollback this task only: others may have changed meanwhile
          if (taskBefore) {
            setTasks((prev) =>
              prev.map((t) => (t.id === taskId ? taskBefore : t)),
            );
          }
          actionError("Failed to update task");
          return;
        }
      }

      if (isNewlyCompleted && taskBefore.isRecurring) {
        await addNextOccurrence({ ...taskBefore, ...normalizedUpdates });
      }
    },
    [session?.user?.id, actionError, addNextOccurrence, pendingWrites],
  );

  /**
   * Delete a task
   */
  const deleteTask = useCallback(
    async (taskId: string) => {
      const deletedTask = tasksRef.current.find((t) => t.id === taskId);

      // Optimistic delete
      setTasks((prev) => prev.filter((t) => t.id !== taskId));
      // A session can only be saved for a task that still exists
      setActiveTaskId((prev) => (prev === taskId ? null : prev));

      if (session?.user?.id) {
        try {
          const supabaseClient = getSupabaseClientOrNull();
          if (!supabaseClient) return;
          const { error } = await pendingWrites.track(
            retryWithBackoff(async () => {
              return supabaseClient
                .from("tasks")
                .delete()
                .eq("id", taskId)
                .eq("user_id", session.user.id);
            }),
          );
          if (error) {
            throw error;
          }
        } catch (err) {
          console.error("Failed to delete task:", err);
          // Bring this task back only: others may be gone meanwhile
          if (deletedTask) setTasks((prev) => [...prev, deletedTask]);
          actionError("Failed to delete task");
        }
      }
    },
    [session?.user?.id, actionError, pendingWrites],
  );

  /**
   * Toggle task completion
   */
  const toggleTask = useCallback(
    async (taskId: string) => {
      const task = tasks.find((t) => t.id === taskId);
      if (!task) return;

      const completed = !task.completed;
      await updateTask(taskId, {
        completed,
        completedAt: completed ? Date.now() : undefined,
        status: completed ? "done" : task.status === "done" ? "todo" : task.status || "todo",
      });
    },
    [tasks, updateTask],
  );

  /**
   * Increment Pomodoro count
   */
  const incrementPomodoro = useCallback(
    async (taskId: string) => {
      const task = tasks.find((t) => t.id === taskId);
      if (!task) return;

      await updateTask(taskId, {
        pomodoroCount: (task.pomodoroCount || 0) + 1,
      });
    },
    [tasks, updateTask],
  );

  /**
   * Add a subtask
   */
  const addSubTask = useCallback(
    async (taskId: string, title: string) => {
      const task = tasks.find((t) => t.id === taskId);
      if (!task) return;

      const newSubTask = {
        id: createId(),
        title,
        completed: false,
        createdAt: Date.now(),
      };

      setTasks((prev) =>
        prev.map((t) =>
          t.id === taskId
            ? { ...t, subTasks: [...(t.subTasks || []), newSubTask] }
            : t,
        ),
      );

      if (session?.user?.id) {
        try {
          const supabaseClient = getSupabaseClientOrNull();
          if (!supabaseClient) return;
          const { error } = await pendingWrites.track(
            retryWithBackoff(async () => {
              return supabaseClient
                .from("subtasks")
                .insert(mapSubTaskToDbInsert(newSubTask, taskId) as any);
            }),
          );
          if (error) {
            throw error;
          }
        } catch (err) {
          console.error("Failed to add subtask:", err);
          setTasks((prev) =>
            prev.map((t) =>
              t.id === taskId
                ? {
                    ...t,
                    subTasks: (t.subTasks || []).filter(
                      (st) => st.id !== newSubTask.id,
                    ),
                  }
                : t,
            ),
          );
          actionError("Failed to add subtask");
        }
      }
    },
    [tasks, session?.user?.id, actionError, pendingWrites],
  );

  /** After a failure: the rest of the list may have changed meanwhile */
  const restoreSubTasks = useCallback(
    (taskId: string, subTasks: Task["subTasks"]) => {
      setTasks((prev) =>
        prev.map((t) => (t.id === taskId ? { ...t, subTasks } : t)),
      );
    },
    [],
  );

  /**
   * Toggle subtask
   */
  const toggleSubTask = useCallback(
    async (taskId: string, subTaskId: string) => {
      const previousSubTasks = tasksRef.current.find(
        (t) => t.id === taskId,
      )?.subTasks;

      const updated = (task: Task) => ({
        ...task,
        subTasks: (task.subTasks || []).map((st) =>
          st.id === subTaskId
            ? {
                ...st,
                completed: !st.completed,
                completedAt: !st.completed ? Date.now() : undefined,
              }
            : st,
        ),
      });

      setTasks((prev) => prev.map((t) => (t.id === taskId ? updated(t) : t)));

      if (session?.user?.id) {
        try {
          const supabaseClient = getSupabaseClientOrNull();
          if (!supabaseClient) return;
          const task = updated(tasksRef.current.find((t) => t.id === taskId)!);
          const subTask = (task.subTasks || []).find((st) => st.id === subTaskId);
          if (!subTask) return;
          const { error } = await pendingWrites.track(
            retryWithBackoff(async () => {
              return supabaseClient
                .from("subtasks")
                .update({
                  completed: subTask.completed,
                  completed_at: subTask.completedAt
                    ? new Date(subTask.completedAt).toISOString()
                    : null,
                })
                .eq("id", subTaskId)
                .eq("task_id", taskId);
            }),
          );
          if (error) {
            throw error;
          }
        } catch (err) {
          console.error("Failed to toggle subtask:", err);
          restoreSubTasks(taskId, previousSubTasks);
          actionError("Failed to toggle subtask");
        }
      }
    },
    [session?.user?.id, actionError, pendingWrites, restoreSubTasks],
  );

  /**
   * Delete subtask
   */
  const deleteSubTask = useCallback(
    async (taskId: string, subTaskId: string) => {
      const previousSubTasks = tasksRef.current.find(
        (t) => t.id === taskId,
      )?.subTasks;

      setTasks((prev) =>
        prev.map((t) =>
          t.id === taskId
            ? {
                ...t,
                subTasks: (t.subTasks || []).filter(
                  (st) => st.id !== subTaskId,
                ),
              }
            : t,
        ),
      );

      if (session?.user?.id) {
        try {
          const supabaseClient = getSupabaseClientOrNull();
          if (!supabaseClient) return;
          const { error } = await pendingWrites.track(
            retryWithBackoff(async () => {
              return supabaseClient
                .from("subtasks")
                .delete()
                .eq("id", subTaskId)
                .eq("task_id", taskId);
            }),
          );
          if (error) {
            throw error;
          }
        } catch (err) {
          console.error("Failed to delete subtask:", err);
          restoreSubTasks(taskId, previousSubTasks);
          actionError("Failed to delete subtask");
        }
      }
    },
    [session?.user?.id, actionError, pendingWrites, restoreSubTasks],
  );

  /**
   * Reorder tasks (drag & drop)
   */
  const reorderTasks = useCallback(
    async (sourceId: string, targetId: string, displayedIds?: string[]) => {
      if (sourceId === targetId) return;

      // Start from the order on screen, so that only the moved task changes
      const position = new Map(displayedIds?.map((id, index) => [id, index]));
      const sorted = TaskService.sortByOrder(tasks).sort(
        (a, b) =>
          (position.get(a.id) ?? Infinity) - (position.get(b.id) ?? Infinity) ||
          0,
      );
      const sourceIndex = sorted.findIndex((t) => t.id === sourceId);
      const targetIndex = sorted.findIndex((t) => t.id === targetId);
      if (sourceIndex < 0 || targetIndex < 0) return;

      const [removed] = sorted.splice(sourceIndex, 1);
      const insertIndex = Math.max(0, targetIndex);
      sorted.splice(insertIndex, 0, removed);

      const reordered = sorted.map((task, index) => ({
        ...task,
        order: index,
      }));

      // Snapshot for rollback
      const previousTasks = tasks;
      setTasks(reordered);

      if (session?.user?.id) {
        try {
          const supabaseClient = getSupabaseClientOrNull();
          if (!supabaseClient) return;
          const { data, error } = await pendingWrites.track(
            retryWithBackoff(async () => {
              return supabaseClient.rpc("bulk_update_task_order", {
                p_user_id: session.user.id,
                p_task_orders: reordered.map(({ id, order }) => ({ id, order })),
              });
            }),
          );
          // This function reports its own failures in the answer
          const failure = (data as { success?: boolean; error?: string }) || {};
          if (error || failure.success === false) {
            throw error || new Error(failure.error);
          }
        } catch (err) {
          console.error("Failed to reorder tasks:", err);
          setTasks(previousTasks);
          actionError("Failed to reorder tasks");
        }
      }
    },
    [tasks, session?.user?.id, actionError, pendingWrites],
  );

  /**
   * Set the active task
   */
  const setActiveTask = useCallback((taskId: string | null) => {
    setActiveTaskId(taskId);
  }, []);

  const refreshTasks = useCallback(async () => {
    setLastAddedTaskId(null);
    await loadFromSupabase();
  }, [loadFromSupabase]);

  // Filtering functions using TaskService
  const getActiveTasks = useCallback(
    () => TaskService.categorizeTasks(tasks).active,
    [tasks],
  );
  const getCompletedTasks = useCallback(
    () => TaskService.categorizeTasks(tasks).completed,
    [tasks],
  );
  const getTasksByPriority = useCallback(
    (priority: Priority) => TaskService.filterByPriority(tasks, priority),
    [tasks],
  );
  const getTasksByTag = useCallback(
    (tagId: string) => TaskService.filterByTag(tasks, tagId),
    [tasks],
  );
  const getOverdueTasks = useCallback(
    () => TaskService.categorizeTasks(tasks).overdue,
    [tasks],
  );
  const sortTasksByPriority = useCallback(
    (tasksToSort: Task[]) => TaskService.sortByPriority(tasksToSort),
    [],
  );
  const sortTasksByOrder = useCallback(
    (tasksToSort: Task[]) => TaskService.sortByOrder(tasksToSort),
    [],
  );

  // Memoized computed values
  const categorized = useMemo(
    () => TaskService.categorizeTasks(tasks),
    [tasks],
  );
  const stats = useMemo(() => TaskService.calculateStats(tasks), [tasks]);
  const getTaskById = useCallback(
    (id: string) => tasks.find((t) => t.id === id),
    [tasks],
  );

  return {
    tasks,
    activeTaskId,
    loading,
    error,
    lastAddedTaskId,
    addTask,
    updateTask,
    deleteTask,
    toggleTask,
    incrementPomodoro,
    setActiveTask,
    addSubTask,
    toggleSubTask,
    deleteSubTask,
    getActiveTasks,
    getCompletedTasks,
    getTasksByPriority,
    getTasksByTag,
    getOverdueTasks,
    sortTasksByPriority,
    sortTasksByOrder,
    reorderTasks,
    categorized,
    stats,
    getTaskById,
    refreshTasks,
  };
}
