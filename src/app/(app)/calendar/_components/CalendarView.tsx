"use client";

/**
 * @fileoverview Calendar view component for visualizing tasks by date.
 * Displays a monthly calendar grid with task indicators and a detail panel.
 */

import { useState, useMemo } from "react";
import { Task } from "@/types";
import {
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  eachDayOfInterval,
  format,
  isSameMonth,
  isSameDay,
  addMonths,
  subMonths,
} from "date-fns";
import Button from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import Input from "@/components/ui/Input";
import { CalendarHeader } from "./CalendarHeader";
import { PriorityLegend } from "./PriorityLegend";
import { MyLoader } from "@/components/shared/MyLoader";
import { CheckIcon } from "@/components/shared/icons";
import { useAppToast } from "@/hooks/useAppToast";
import { DateTimeService } from "@/lib/domain";

interface CalendarViewProps {
  tasks: Task[];
  onTaskClick?: (task: Task) => void;
  /** Resolves to false when the task could not be saved */
  onCreateTask?: (title: string, date: Date) => Promise<boolean>;
}

export default function CalendarView({
  tasks,
  onTaskClick,
  onCreateTask,
}: CalendarViewProps) {
  const { actionError } = useAppToast();
  const [currentDate, setCurrentDate] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [showQuickAdd, setShowQuickAdd] = useState(false);
  const [quickAddDate, setQuickAddDate] = useState<Date | null>(null);
  const [newTaskTitle, setNewTaskTitle] = useState("");
  const [creating, setCreating] = useState(false);

  const monthStart = startOfMonth(currentDate);
  const monthEnd = endOfMonth(currentDate);
  const calendarStart = startOfWeek(monthStart);
  const calendarEnd = endOfWeek(monthEnd);

  const days = eachDayOfInterval({ start: calendarStart, end: calendarEnd });

  const tasksByDate = useMemo(() => {
    const map = new Map<string, Task[]>();

    tasks.forEach((task) => {
      if (task.status === "cancelled") return;
      if (task.startDate) {
        const dateKey = format(new Date(task.startDate), "yyyy-MM-dd");
        if (!map.has(dateKey)) {
          map.set(dateKey, []);
        }
        map.get(dateKey)!.push(task);
      }
      if (task.dueDate) {
        const dateKey = format(new Date(task.dueDate), "yyyy-MM-dd");
        if (!map.has(dateKey)) {
          map.set(dateKey, []);
        }
        // Only add if not already added from startDate
        const existing = map.get(dateKey)!;
        if (!existing.some((t) => t.id === task.id)) {
          existing.push(task);
        }
      }
    });

    return map;
  }, [tasks]);

  const getTasksForDate = (date: Date) => {
    const dateKey = format(date, "yyyy-MM-dd");
    return tasksByDate.get(dateKey) || [];
  };

  const selectedDateTasks = selectedDate ? getTasksForDate(selectedDate) : [];

  const handleDateClick = (date: Date) => {
    setSelectedDate(date);
    // A day with tasks shows them first; adding is one click away beside them
    if (getTasksForDate(date).length === 0) openQuickAdd(date);
  };

  const openQuickAdd = (date: Date) => {
    if (!onCreateTask) return;
    setQuickAddDate(date);
    setShowQuickAdd(true);
  };

  const handleQuickAddTask = async () => {
    if (creating || !newTaskTitle.trim()) return;
    if (!quickAddDate || !onCreateTask) return;

    setCreating(true);
    try {
      const created = await onCreateTask(newTaskTitle.trim(), quickAddDate);
      // On failure the error is shown and the title stays in the field
      if (created) {
        setNewTaskTitle("");
        setShowQuickAdd(false);
      }
    } catch (error) {
      console.error("Error creating task:", error);
      actionError(error, "Failed to create task.");
    } finally {
      setCreating(false);
    }
  };

  const getPriorityColor = (priority?: "low" | "medium" | "high") => {
    switch (priority) {
      case "high":
        return "bg-error";
      case "medium":
        return "bg-warning";
      case "low":
        return "bg-success";
      default:
        return "bg-info";
    }
  };

  return (
    <div className="space-y-6">
      <CalendarHeader
        currentDate={currentDate}
        onPreviousMonth={() => setCurrentDate(subMonths(currentDate, 1))}
        onNextMonth={() => setCurrentDate(addMonths(currentDate, 1))}
        onToday={() => setCurrentDate(new Date())}
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Calendar Grid */}
        <div className="lg:col-span-2">
          <Card className="lg:p-4">
            {/* Day Headers */}
            <div className="grid grid-cols-7 gap-2 mb-2">
              {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => (
                <div
                  key={day}
                  className="text-center text-lg font-semibold text-muted-foreground py-2"
                >
                  {day}
                </div>
              ))}
            </div>

            {/* Calendar Days */}
            <div className="grid grid-cols-7 gap-2">
              {days.map((day, index) => {
                const dayTasks = getTasksForDate(day);
                const isCurrentMonth = isSameMonth(day, currentDate);
                const isSelected = selectedDate && isSameDay(day, selectedDate);
                const isDayToday = DateTimeService.isToday(day.getTime());

                return (
                  <button
                    key={index}
                    onClick={() => handleDateClick(day)}
                    className={`
                                            min-h-[50px] lg:min-h-[100px] p-2 rounded-lg border transition-all cursor-pointer
                                            ${isCurrentMonth ? "bg-card" : "bg-muted/30"}
                                            ${isSelected ? "border-primary border-2 bg-primary/10" : "border-border"}
                                            ${isDayToday ? "ring-2 ring-primary/50" : ""}
                                            hover:bg-accent
                                        `}
                  >
                    <div className="text-left">
                      <div
                        className={`text-sm font-semibold mb-1 ${
                          isDayToday
                            ? "text-primary"
                            : isCurrentMonth
                              ? "text-foreground"
                              : "text-muted-foreground"
                        }`}
                      >
                        {format(day, "d")}
                      </div>
                      <div className="space-y-1">
                        {dayTasks.slice(0, 3).map((task) => (
                          <div
                            key={task.id}
                            className={`text-xs px-1.5 py-0.5 rounded ${getPriorityColor(task.priority)} text-white truncate`}
                            title={task.title}
                          >
                            {task.title}
                          </div>
                        ))}
                        {dayTasks.length > 3 && (
                          <div className="text-xs text-muted-foreground">
                            +{dayTasks.length - 3} more
                          </div>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </Card>
        </div>

        {/* Selected Date Tasks */}
        <div className="lg:col-span-1">
          <Card className="p-4">
            <h3 className="text-xl font-semibold mb-4">
              {selectedDate
                ? format(selectedDate, "MMM d, yyyy")
                : "Select a date"}
            </h3>

            {selectedDate && (
              <>
                {selectedDateTasks.length === 0 ? (
                  <p className="text-lg text-muted-foreground text-center py-8">
                    No tasks scheduled for this day
                  </p>
                ) : (
                  <div className="space-y-2 max-h-[500px] overflow-y-auto">
                    {selectedDateTasks.map((task) => (
                      <button
                        key={task.id}
                        onClick={() => onTaskClick?.(task)}
                        className="w-full text-left p-3 rounded-lg border border-border hover:bg-accent transition-colors cursor-pointer"
                      >
                        <div className="flex items-start gap-2">
                          <div
                            className={`w-3 h-3 rounded-full mt-1 ${getPriorityColor(task.priority)}`}
                          ></div>
                          <div className="flex-1 min-w-0">
                            <div className="font-medium truncate">
                              {task.title}
                            </div>
                            {task.startTime && (
                              <div className="text-xs text-muted-foreground mt-1">
                                {task.startTime}
                                {task.endTime && ` - ${task.endTime}`}
                              </div>
                            )}
                            {task.estimatedDuration && (
                              <div className="text-xs text-muted-foreground">
                                {task.estimatedDuration} min
                              </div>
                            )}
                            {task.notes && (
                              <div className="text-xs text-muted-foreground mt-1 line-clamp-2">
                                {task.notes}
                              </div>
                            )}
                          </div>
                          {task.completed && (
                            <div>
                              <CheckIcon size={20} className="text-success" />
                            </div>
                          )}
                        </div>
                      </button>
                    ))}
                  </div>
                )}
                {onCreateTask && (
                  <Button
                    size="sm"
                    className="mt-4"
                    onClick={() => openQuickAdd(selectedDate)}
                  >
                    Add Task
                  </Button>
                )}
              </>
            )}
          </Card>

          {/* Legend */}
          <Card className="p-4 mt-4">
            <h3 className="text-xl font-semibold mb-8">Priority Legend</h3>
            <PriorityLegend />
          </Card>
        </div>
      </div>

      {/* Quick Add Task Modal */}
      {showQuickAdd && quickAddDate && (
        <div className="fixed inset-0 bg-overlay flex items-center justify-center z-50">
          <Card className="w-full max-w-md mx-4 p-6">
            <h3 className="text-xl font-semibold mb-4">
              Add Task for {format(quickAddDate, "MMM d, yyyy")}
            </h3>
            <Input
              placeholder="Task title..."
              value={newTaskTitle}
              onChange={(e) => setNewTaskTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleQuickAddTask();
                if (e.key === "Escape") setShowQuickAdd(false);
              }}
              autoFocus
            />
            <div className="flex gap-2 mt-4">
              <Button
                onClick={handleQuickAddTask}
                disabled={!newTaskTitle.trim() || creating}
              >
                {creating ? <MyLoader label="Creating task" /> : "Create Task"}
              </Button>
              <Button
                variant="secondary"
                onClick={() => {
                  setShowQuickAdd(false);
                  setNewTaskTitle("");
                }}
              >
                Cancel
              </Button>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
