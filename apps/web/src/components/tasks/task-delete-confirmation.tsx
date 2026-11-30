import { DialogPresence } from "@avazal/ui/components/ui/dialog/dialog-presence";
import { DeleteTaskDialog } from "@/components/tasks/delete-task-dialog";
import type { useTaskDelete } from "@/components/tasks/use-task-delete";

export function TaskDeleteConfirmation({
  deletion,
}: {
  readonly deletion: ReturnType<typeof useTaskDelete>;
}) {
  return (
    <DialogPresence value={deletion.target}>
      {(target) => (
        <DeleteTaskDialog
          onClose={deletion.close}
          onDelete={deletion.confirm}
          onDeleted={deletion.finish}
          target={target}
        />
      )}
    </DialogPresence>
  );
}
