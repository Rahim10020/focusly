/**
 * @fileoverview Turns an edited subtask list into single add / tick / delete calls.
 */

import { SubTask } from "@/types";

type EditedSubTask = { id?: string; title: string; completed: boolean };

interface SubTaskHandlers {
  onAdd: (title: string) => void;
  onToggle: (subTaskId: string) => void;
  onDelete: (subTaskId: string) => void;
}

/**
 * Compares the list returned by SubTaskManager with the saved one and calls
 * the handler matching each difference.
 */
export function applySubTaskChanges(
  previous: SubTask[],
  next: EditedSubTask[],
  { onAdd, onToggle, onDelete }: SubTaskHandlers,
): void {
  const nextById = new Map(
    next.filter((subTask) => subTask.id).map((subTask) => [subTask.id, subTask]),
  );

  previous.forEach((subTask) => {
    const edited = nextById.get(subTask.id);
    if (!edited) onDelete(subTask.id);
    else if (edited.completed !== subTask.completed) onToggle(subTask.id);
  });
  next
    .filter((subTask) => !subTask.id)
    .forEach((subTask) => onAdd(subTask.title));
}
