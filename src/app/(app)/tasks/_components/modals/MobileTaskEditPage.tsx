"use client";

import { useState } from "react";
import { ArrowLeftLgIcon } from "@/components/shared/icons";
import { Priority, SubDomain, Task } from "@/types";
import { DateTimeService } from "@/lib/domain/services/DateTimeService";
import { applySubTaskChanges } from "@/lib/utils/subTaskChanges";
import TaskModalHeader from "./TaskModalHeader";
import TaskFormContent from "./TaskFormContent";
import TaskViewFooter from "./details/TaskViewFooter";
import { TaskMetaInfo } from "../items/TaskMetaInfo";
import MobileTaskOptions from "./MobileTaskOptions";

interface MobileTaskEditPageProps {
  task: Task;
  onClose: () => void;
  onUpdate: (updates: Partial<Task>) => void;
  onAddSubTask: (title: string) => void;
  onToggleSubTask: (subTaskId: string) => void;
  onDeleteSubTask: (subTaskId: string) => void;
}

export default function MobileTaskEditPage({ task, onClose, onUpdate, onAddSubTask, onToggleSubTask, onDeleteSubTask }: MobileTaskEditPageProps) {
  const [title, setTitle] = useState(task.title || "");
  const [priority, setPriority] = useState<Priority | undefined>(task.priority);
  const [dueDate, setDueDate] = useState(DateTimeService.toDateInput(task.dueDate));
  const [startDate, setStartDate] = useState(DateTimeService.toDateInput(task.startDate));
  const [startTime, setStartTime] = useState(task.startTime || "");
  const [endTime, setEndTime] = useState(task.endTime || "");
  const [estimatedDuration, setEstimatedDuration] = useState(task.estimatedDuration?.toString() || "");
  const [selectedSubDomain, setSelectedSubDomain] = useState<SubDomain | undefined>(task.subDomain);
  const subTasks = task.subTasks || [];
  const [isRecurring, setIsRecurring] = useState(task.isRecurring || false);
  const [recurrencePattern, setRecurrencePattern] = useState<"daily" | "weekly" | "monthly" | "custom">(task.recurrencePattern || "daily");
  const [recurrenceInterval, setRecurrenceInterval] = useState((task.recurrenceInterval || 1).toString());
  const [recurrenceDaysOfWeek, setRecurrenceDaysOfWeek] = useState<number[]>(task.recurrenceDaysOfWeek || [1, 3, 5]);
  const [recurrenceEndDate, setRecurrenceEndDate] = useState(task.recurrenceEndDate || "");

  const handleSave = (extra?: Partial<Task>) => onUpdate({
    title: title.trim(), priority,
    dueDate: DateTimeService.parseDateInput(dueDate, "end"),
    startDate: DateTimeService.parseDateInput(startDate),
    startTime: startTime || undefined, endTime: endTime || undefined,
    estimatedDuration: estimatedDuration ? parseInt(estimatedDuration) : undefined,
    subDomain: selectedSubDomain, isRecurring: isRecurring || undefined,
    recurrencePattern: isRecurring ? recurrencePattern : undefined,
    recurrenceInterval: isRecurring ? parseInt(recurrenceInterval) || 1 : undefined,
    recurrenceDaysOfWeek: isRecurring && recurrencePattern === "custom" ? recurrenceDaysOfWeek : undefined,
    recurrenceEndDate: isRecurring && recurrenceEndDate ? recurrenceEndDate : undefined,
    ...extra,
  });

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

  const handleSubTasksChange = (
    nextSubTasks: { id?: string; title: string; completed: boolean }[],
  ) =>
    applySubTaskChanges(subTasks, nextSubTasks, {
      onAdd: onAddSubTask,
      onToggle: onToggleSubTask,
      onDelete: onDeleteSubTask,
    });

  return (
    <div className="-mx-6 -my-8 min-h-[calc(100vh-4rem)] bg-card flex flex-col">
      <div className="border-b border-border px-4 py-3">
        <button type="button" onClick={onClose} className="flex items-center gap-2 text-foreground" aria-label="Back to tasks">
          <ArrowLeftLgIcon size={20} /> <span className="font-semibold">Edit Task</span>
        </button>
      </div>
      <TaskModalHeader isEditing isFullScreen={false} onFullScreenToggle={() => {}} showFullScreenToggle={false} showCloseButton={false} onClose={onClose} />
      <div className="flex-1 p-4 space-y-8 overflow-y-auto">
        <TaskFormContent title={title} priority={priority} startDate={startDate} dueDate={dueDate} startTime={startTime} endTime={endTime} estimatedDuration={estimatedDuration} isRecurring={isRecurring} recurrencePattern={recurrencePattern} recurrenceInterval={recurrenceInterval} recurrenceDaysOfWeek={recurrenceDaysOfWeek} recurrenceEndDate={recurrenceEndDate} onTitleChange={setTitle} onPriorityChange={setPriority} onStartDateChange={setStartDate} onDueDateChange={setDueDate} onStartTimeChange={handleStartTimeChange} onEndTimeChange={handleEndTimeChange} onDurationChange={setEstimatedDuration} onIsRecurringChange={setIsRecurring} onRecurrencePatternChange={setRecurrencePattern} onRecurrenceIntervalChange={setRecurrenceInterval} onRecurrenceDaysOfWeekChange={setRecurrenceDaysOfWeek} onRecurrenceEndDateChange={setRecurrenceEndDate} />
        <MobileTaskOptions selectedSubDomain={selectedSubDomain} onSubDomainChange={setSelectedSubDomain} subTasks={subTasks} onSubTasksChange={handleSubTasksChange} />
        <TaskMetaInfo createdAt={task.createdAt} completedAt={task.completedAt} pomodoroCount={task.pomodoroCount} />
      </div>
      <TaskViewFooter task={task} onClose={onClose} onSave={handleSave} isValid={!!title.trim()} />
    </div>
  );
}
