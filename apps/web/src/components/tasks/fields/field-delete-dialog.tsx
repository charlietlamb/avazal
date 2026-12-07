import type { TaskField } from "@avazal/schema/tasks/tasks";
import { DialogFooter } from "@avazal/ui/components/dialog-frame/dialog-footer";
import { DialogFrame } from "@avazal/ui/components/dialog-frame/dialog-frame";
import { DialogPanel } from "@avazal/ui/components/dialog-frame/dialog-panel";
import { DialogPresence } from "@avazal/ui/components/ui/dialog/dialog-presence";
import { useMutation } from "@tanstack/react-query";
import { failureReason } from "@/chat/composer/sending/send-failure";
import { useTasks } from "@/components/tasks/tasks-context";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { deleteNotice, valueCount } from "@/tasks/fields/todo-fields";

function FieldDeleteDialog({
  field,
  onClose,
}: {
  readonly field: TaskField;
  readonly onClose: () => void;
}) {
  const { deleteField, source } = useTasks("deleteField", "source");
  const remove = useMutation({
    meta: INLINE_ERRORS,
    mutationFn: () => deleteField(field),
    onSuccess: onClose,
  });
  return (
    <DialogPanel
      description={deleteNotice(field, valueCount(source, field))}
      onClose={onClose}
      pending={remove.isPending}
      title={`Delete ${field.name}?`}
      width="confirm"
    >
      {remove.isError ? (
        <DialogFrame.Failure
          reason={failureReason(remove.error, "Avazal")}
          title={`Couldn't delete ${field.name}`}
        />
      ) : null}
      <DialogFooter
        label="Delete field"
        onCancel={onClose}
        onConfirm={() => remove.mutate()}
        pending={remove.isPending}
        pendingLabel="Deleting…"
        tone="destructive"
      />
    </DialogPanel>
  );
}

export function FieldDeleteConfirmation() {
  const { fieldEdit, setFieldEdit } = useTasks("fieldEdit", "setFieldEdit");
  return (
    <DialogPresence value={fieldEdit?._tag === "Delete" && fieldEdit.field}>
      {(field) => (
        <FieldDeleteDialog field={field} onClose={() => setFieldEdit(null)} />
      )}
    </DialogPresence>
  );
}
