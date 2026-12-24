import Button from "@/components/ui/Button";
import { Task } from "@/types";

interface TaskDetailsModalFooterProps {
  task: Task;
  onClose: () => void;
  /** Saves the form, along with the given extra changes */
  onSave: (extra?: Partial<Task>) => void;
  isValid: boolean;
}

export default function TaskDetailsModalFooter({
  task,
  onClose,
  onSave,
  isValid,
}: TaskDetailsModalFooterProps) {
  return (
    <div className="sticky bottom-0 bg-card border-t border-border p-6 flex justify-between gap-3">
      <Button
        onClick={() => {
          onSave({ completed: !task.completed });
          onClose();
        }}
        variant="secondary"
        disabled={!isValid}
      >
        {task.completed ? "Mark as Incomplete" : "Mark as Complete"}
      </Button>
      <div className="flex gap-3">
        <Button variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button
          variant="primary"
          disabled={!isValid}
          onClick={() => {
            onSave();
            onClose();
          }}
        >
          Save Changes
        </Button>
      </div>
    </div>
  );
}
