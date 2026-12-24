/**
 * @fileoverview TaskDetailsModal component for viewing and editing task details.
 */

"use client";

import { useState } from "react";
import { CaretDownMdIcon } from "@/components/shared/icons";
import {
  Task,
  Priority,
  SubDomain,
  DOMAINS,
  getDomainFromSubDomain,
} from "@/types";
import TaskModalHeader from "./TaskModalHeader";
import TaskFormContent from "./TaskFormContent";
import CategorySelector from "../forms/CategorySelector";
import { TaskMetaInfo } from "../items/TaskMetaInfo";
import SubTaskManager from "../items/SubTaskManager";
import { DateTimeService } from "@/lib/domain/services/DateTimeService";
import { applySubTaskChanges } from "@/lib/utils/subTaskChanges";
import TaskViewFooter from "./details/TaskViewFooter";
import { useIsMobile } from "@/hooks/useIsMobile";
import MobileTaskEditPage from "./MobileTaskEditPage";

interface TaskDetailsModalProps {
  task: Task;
  onClose: () => void;
  onUpdate: (updates: Partial<Task>) => void;
  onAddSubTask: (title: string) => void;
  onToggleSubTask: (subTaskId: string) => void;
  onDeleteSubTask: (subTaskId: string) => void;
}

export default function TaskDetailsModal(props: TaskDetailsModalProps) {
  const {
    task,
    onClose,
    onUpdate,
    onAddSubTask,
    onToggleSubTask,
    onDeleteSubTask,
  } = props;
  const isMobile = useIsMobile();
  const [isFullScreen, setIsFullScreen] = useState(false);
  const [title, setTitle] = useState(task.title || "");
  const [notes] = useState(task.notes || "");
  const [priority, setPriority] = useState<Priority | undefined>(task.priority);
  const [selectedTags] = useState<string[]>(task.tags || []);
  const [dueDate, setDueDate] = useState(
    DateTimeService.toDateInput(task.dueDate),
  );
  const [startDate, setStartDate] = useState(
    DateTimeService.toDateInput(task.startDate),
  );
  const [startTime, setStartTime] = useState(task.startTime || "");
  const [endTime, setEndTime] = useState(task.endTime || "");
  const [estimatedDuration, setEstimatedDuration] = useState(
    task.estimatedDuration?.toString() || "",
  );
  const [selectedSubDomain, setSelectedSubDomain] = useState<
    SubDomain | undefined
  >(task.subDomain);
  const [isCategoriesOpen, setIsCategoriesOpen] = useState(false);
  const [isSubTasksOpen, setIsSubTasksOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [isRecurring, setIsRecurring] = useState(task.isRecurring || false);
  const [recurrencePattern, setRecurrencePattern] = useState<'daily' | 'weekly' | 'monthly' | 'custom'>(task.recurrencePattern || 'daily');
  const [recurrenceInterval, setRecurrenceInterval] = useState((task.recurrenceInterval || 1).toString());
  const [recurrenceDaysOfWeek, setRecurrenceDaysOfWeek] = useState<number[]>(task.recurrenceDaysOfWeek || [1, 3, 5]);
  const [recurrenceEndDate, setRecurrenceEndDate] = useState(task.recurrenceEndDate || "");

  const handleStartTimeChange = (value: string) => {
    setStartTime(value);
    const duration = DateTimeService.calculateTimeDuration(value, endTime);
    if (duration !== null) setEstimatedDuration(duration);
  };

  const handleEndTimeChange = (value: string) => {
    setEndTime(value);
    const duration = DateTimeService.calculateTimeDuration(startTime, value);
    if (duration !== null) setEstimatedDuration(duration);
  };

  const handleSave = (extra?: Partial<Task>) => {
    onUpdate({
      title: title.trim(),
      priority,
      tags: selectedTags.length > 0 ? selectedTags : undefined,
      dueDate: DateTimeService.parseDateInput(dueDate, "end"),
      startDate: DateTimeService.parseDateInput(startDate),
      startTime: startTime || undefined,
      endTime: endTime || undefined,
      estimatedDuration: estimatedDuration
        ? parseInt(estimatedDuration)
        : undefined,
      notes: notes.trim() || undefined,
      subDomain: selectedSubDomain,
      isRecurring: isRecurring || undefined,
      recurrencePattern: isRecurring ? recurrencePattern : undefined,
      recurrenceInterval: isRecurring ? parseInt(recurrenceInterval) || 1 : undefined,
      recurrenceDaysOfWeek: isRecurring && recurrencePattern === 'custom' ? recurrenceDaysOfWeek : undefined,
      recurrenceEndDate: isRecurring && recurrenceEndDate ? recurrenceEndDate : undefined,
      ...extra,
    });
  };

  if (!task) return null;

  if (isMobile) {
    return <MobileTaskEditPage {...props} />;
  }

  const modalClasses = isFullScreen
    ? "fixed inset-0 z-50 bg-background"
    : "fixed inset-0 z-50 flex items-center justify-center p-4 bg-overlay backdrop-blur-sm";
  const contentClasses = isFullScreen
    ? "w-full h-full bg-card border-0 rounded-none shadow-none overflow-y-auto"
    : "w-full max-w-2xl max-h-[90vh] bg-card border border-border rounded-2xl shadow-2xl overflow-hidden flex flex-col";

  return (
    <div className={modalClasses}>
      <div className={contentClasses}>
        <TaskModalHeader
          isEditing={true}
          isFullScreen={isFullScreen}
          onFullScreenToggle={() => setIsFullScreen(!isFullScreen)}
          onClose={onClose}
        />

        <div
          className={`${isFullScreen ? "p-6 space-y-8" : "p-6 space-y-8"} overflow-y-auto flex-1 min-h-0`}
        >
          <TaskFormContent
            title={title}
            priority={priority}
            startDate={startDate}
            dueDate={dueDate}
            startTime={startTime}
            endTime={endTime}
            estimatedDuration={estimatedDuration}
            isRecurring={isRecurring}
            recurrencePattern={recurrencePattern}
            recurrenceInterval={recurrenceInterval}
            recurrenceDaysOfWeek={recurrenceDaysOfWeek}
            recurrenceEndDate={recurrenceEndDate}
            onTitleChange={setTitle}
            onPriorityChange={setPriority}
            onStartDateChange={setStartDate}
            onDueDateChange={setDueDate}
            onStartTimeChange={handleStartTimeChange}
            onEndTimeChange={handleEndTimeChange}
            onDurationChange={setEstimatedDuration}
            onIsRecurringChange={setIsRecurring}
            onRecurrencePatternChange={setRecurrencePattern}
            onRecurrenceIntervalChange={setRecurrenceInterval}
            onRecurrenceDaysOfWeekChange={setRecurrenceDaysOfWeek}
            onRecurrenceEndDateChange={setRecurrenceEndDate}
          />
          <TaskMetaInfo
            createdAt={task.createdAt}
            completedAt={task.completedAt}
            pomodoroCount={task.pomodoroCount}
          />

          <div className="space-y-4">
            <button
              onClick={() => setIsCategoriesOpen(!isCategoriesOpen)}
              className="w-full flex items-center justify-between p-2 cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <CaretDownMdIcon
                  size={32}
                  className={`text-muted-foreground transition-transform ${isCategoriesOpen ? "rotate-180" : ""}`}
                />
                <span className="text-lg font-medium text-foreground">
                  Categories
                </span>
                {selectedSubDomain && (
                  <span className="text-sm text-muted-foreground">
                    {
                      DOMAINS[getDomainFromSubDomain(selectedSubDomain)]
                        ?.subDomains[selectedSubDomain].name
                    }
                  </span>
                )}
              </div>
            </button>

            {isCategoriesOpen && (
              <div className="space-y-4 animate-slide-down">
                <CategorySelector
                  selectedSubDomain={selectedSubDomain}
                  onChange={setSelectedSubDomain}
                  searchQuery={searchQuery}
                  onSearchChange={setSearchQuery}
                />
              </div>
            )}
          </div>

          <div className="space-y-4">
            <button
              onClick={() => setIsSubTasksOpen(!isSubTasksOpen)}
              className="w-full flex items-center justify-between p-2 cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <CaretDownMdIcon
                  size={32}
                  className={`text-muted-foreground transition-transform ${isSubTasksOpen ? "rotate-180" : ""}`}
                />
                <span className="text-lg font-medium text-foreground">
                  Subtasks
                </span>
                {(task.subTasks || []).length > 0 && (
                  <span className="text-sm text-muted-foreground">
                    {
                      (task.subTasks || []).filter((t) => t.completed)
                        .length
                    }
                    /{(task.subTasks || []).length}
                  </span>
                )}
              </div>
            </button>

            {isSubTasksOpen && (
              <div className="space-y-4 animate-slide-down">
                <SubTaskManager
                  subTasks={task.subTasks || []}
                  onSubTasksChange={(next) =>
                    applySubTaskChanges(task.subTasks || [], next, {
                      onAdd: onAddSubTask,
                      onToggle: onToggleSubTask,
                      onDelete: onDeleteSubTask,
                    })
                  }
                />
              </div>
            )}
          </div>
        </div>

        <TaskViewFooter
          task={task}
          onClose={onClose}
          onSave={handleSave}
          isValid={!!title.trim()}
        />
      </div>
    </div>
  );
}
