/**
 * @fileoverview TaskModalFooter component for modal footer actions.
 */

import Button from "@/components/ui/Button";

interface TaskModalFooterProps {
  isEditing: boolean;
  isValid: boolean;
  isSaving?: boolean;
  onClose: () => void;
  onSubmit: () => void;
}

export default function TaskModalFooter({
  isEditing,
  isValid,
  isSaving = false,
  onClose,
  onSubmit,
}: TaskModalFooterProps) {
  return (
    <div className="sticky bottom-0 bg-card border-t border-border p-6 flex justify-end gap-3">
      <Button variant="ghost" onClick={onClose}>
        Cancel
      </Button>
      <Button variant="primary" onClick={onSubmit} disabled={!isValid} loading={isSaving}>
        {isEditing ? "Save Changes" : "Create Task"}
      </Button>
    </div>
  );
}
