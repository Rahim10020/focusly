"use client";

import { useState, memo, useEffect, useRef } from "react";
import { Task, Tag } from "@/types";
import { DateTimeService } from "@/lib/domain/services/DateTimeService";
import Button from "@/components/ui/Button";
import TaskItem from "../items/TaskItem";

/**
 * Props for the TaskList component.
 */
interface TaskListProps {
  tasks: Task[];
  activeTaskId: string | null;
  tags: Tag[];
  sortType: SortType;
  sortTasks: (taskList: Task[]) => Task[];
  onToggle: (id: string) => void;
  onDelete: (id: string) => void;
  onSelectTask: (id: string | null) => void;
  onUpdate: (id: string, updates: Partial<Task>) => void;
  onAddSubTask: (taskId: string, title: string) => void;
  onToggleSubTask: (taskId: string, subTaskId: string) => void;
  onDeleteSubTask: (taskId: string, subTaskId: string) => void;
  onReorder: (sourceId: string, targetId: string) => void;
  searchQuery?: string;
  lastAddedTaskId?: string | null;
  selectedTaskIds?: Set<string>;
  onToggleSelection?: (taskId: string) => void;
  onSelectAll?: () => void;
  onClearSelection?: () => void;
  onBulkComplete?: () => void;
  onBulkDelete?: () => void;
}

/** Available tab types for task categorization */
type TabType = "today" | "tomorrow" | "others" | "completed";

/** Available sort types for task ordering */
type SortType = "default" | "manual" | "alphabetical" | "createdAt" | "priority";

function TaskList({
  tasks,
  activeTaskId,
  tags,
  sortTasks,
  onToggle,
  onDelete,
  onSelectTask,
  onUpdate,
  onAddSubTask,
  onToggleSubTask,
  onDeleteSubTask,
  onReorder,
  searchQuery: _searchQuery,
  lastAddedTaskId,
  selectedTaskIds,
  onToggleSelection,
  onSelectAll: _onSelectAll,
  onClearSelection: _onClearSelection,
  onBulkComplete: _onBulkComplete,
  onBulkDelete: _onBulkDelete,
}: TaskListProps) {
  const [activeTab, setActiveTab] = useState<TabType>("today");
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  // Highlight a freshly created task and switch once to the tab that contains
  // it: later changes in the list must not move the user to another tab
  const shownTaskIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (!lastAddedTaskId || shownTaskIdRef.current === lastAddedTaskId) return;
    const added = tasks.find((task) => task.id === lastAddedTaskId);
    if (!added || added.completed) return;
    shownTaskIdRef.current = lastAddedTaskId;

    if (added.dueDate && DateTimeService.isToday(added.dueDate)) {
      setActiveTab("today");
    } else if (added.dueDate && DateTimeService.isTomorrow(added.dueDate)) {
      setActiveTab("tomorrow");
    } else {
      setActiveTab("others");
    }
  }, [lastAddedTaskId, tasks]);

  const activeTasks = tasks.filter(
    (task) => !task.completed && task.status !== "cancelled",
  );

  const todayTasks = sortTasks(
    activeTasks.filter(
      (task) => task.dueDate && DateTimeService.isToday(task.dueDate),
    ),
  );

  const tomorrowTasks = sortTasks(
    activeTasks.filter(
      (task) => task.dueDate && DateTimeService.isTomorrow(task.dueDate),
    ),
  );

  const otherTasks = sortTasks(
    activeTasks.filter(
      (task) =>
        !task.dueDate ||
        (!DateTimeService.isToday(task.dueDate) &&
          !DateTimeService.isTomorrow(task.dueDate)),
    ),
  );

  const completedTasks = sortTasks(tasks.filter((task) => task.completed));

  const handleDragStart = (index: number) => {
    setDraggedIndex(index);
  };

  const handleDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault();
    if (draggedIndex !== null && draggedIndex !== index) {
      setDragOverIndex(index);
    }
  };

  const handleDragEnd = () => {
    if (
      draggedIndex !== null &&
      dragOverIndex !== null &&
      draggedIndex !== dragOverIndex
    ) {
      const source = currentTasks[draggedIndex];
      const target = currentTasks[dragOverIndex];
      if (source && target) {
        onReorder(source.id, target.id);
      }
    }
    setDraggedIndex(null);
    setDragOverIndex(null);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    handleDragEnd();
  };

  if (tasks.length === 0) {
    return (
      <div className="text-center py-12 text-muted-foreground">
        <p>No tasks yet. Add one to get started!</p>
      </div>
    );
  }

  const getCurrentTasks = () => {
    switch (activeTab) {
      case "today":
        return todayTasks;
      case "tomorrow":
        return tomorrowTasks;
      case "others":
        return otherTasks;
      case "completed":
        return completedTasks;
      default:
        return [];
    }
  };

  const currentTasks = getCurrentTasks();

  const tabs = [
    { id: "today" as TabType, label: "Today", count: todayTasks.length },
    {
      id: "tomorrow" as TabType,
      label: "Tomorrow",
      count: tomorrowTasks.length,
    },
    { id: "others" as TabType, label: "Others", count: otherTasks.length },
    {
      id: "completed" as TabType,
      label: "Completed",
      count: completedTasks.length,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-border pb-2">
        {tabs.map((tab) => (
          <Button
            key={tab.id}
            variant={activeTab === tab.id ? "primary" : "ghost"}
            size="sm"
            onClick={() => setActiveTab(tab.id)}
            className="text-xs"
          >
            {tab.label} ({tab.count})
          </Button>
        ))}
      </div>

      {/* Task List */}
      {currentTasks.length > 0 ? (
        <div className="space-y-2">
          {currentTasks.map((task, index) => (
            <div
              key={task.id}
              draggable={activeTab !== "completed"}
              onDragStart={() => handleDragStart(index)}
              onDragOver={(e) => handleDragOver(e, index)}
              onDragEnd={handleDragEnd}
              onDrop={handleDrop}
              className={`transition-all ${
                task.id === lastAddedTaskId
                  ? "rounded-xl ring-2 ring-primary/50 animate-pulse-soft"
                  : ""
              } ${
                dragOverIndex === index &&
                draggedIndex !== index &&
                activeTab !== "completed"
                  ? "border-t-2 border-primary pt-2"
                  : ""
              }`}
            >
              <TaskItem
                task={task}
                isActive={activeTaskId === task.id}
                tags={tags}
                onToggle={onToggle}
                onDelete={onDelete}
                onSelect={onSelectTask}
                onUpdate={onUpdate}
                onAddSubTask={onAddSubTask}
                onToggleSubTask={onToggleSubTask}
                onDeleteSubTask={onDeleteSubTask}
                isDragging={draggedIndex === index}
                dragHandleProps={{
                  draggable: activeTab !== "completed",
                }}
                isSelected={selectedTaskIds?.has(task.id)}
                onToggleSelection={onToggleSelection}
              />
            </div>
          ))}
        </div>
      ) : (
        <div className="text-center py-12 text-muted-foreground">
          <p>No tasks in this category.</p>
        </div>
      )}
    </div>
  );
}

// Export memoized version to prevent unnecessary re-renders
export default memo(TaskList);
