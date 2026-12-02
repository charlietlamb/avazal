import type { Trigger } from "@avazal/schema/ambient/triggers/trigger";
import { ConfirmDialog } from "@avazal/ui/components/dialog/confirm-dialog";
import { DialogPresence } from "@avazal/ui/components/ui/dialog/dialog-presence";
import { useRemoveTrigger } from "@/triggers/triggers-queries";

export function DeleteTriggerDialog({
  onClose,
  onDeleted,
  trigger,
}: {
  readonly onClose: () => void;
  readonly onDeleted: () => void;
  readonly trigger: Trigger | null;
}) {
  const remove = useRemoveTrigger();
  return (
    <DialogPresence value={trigger}>
      {(removing) => (
        <ConfirmDialog
          confirmLabel="Delete"
          description="It stops at once. Runs it already started keep going."
          onClose={onClose}
          onConfirm={async () => {
            await remove(removing.id);
            onDeleted();
          }}
          title={`Delete ${removing.name}?`}
          tone="destructive"
        />
      )}
    </DialogPresence>
  );
}
