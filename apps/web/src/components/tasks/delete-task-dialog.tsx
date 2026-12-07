import type { ExternalId } from "@avazal/schema/chat/ids";
import { fieldWithRole } from "@avazal/schema/tasks/tasks";
import { DialogFooter } from "@avazal/ui/components/dialog-frame/dialog-footer";
import { DialogFrame } from "@avazal/ui/components/dialog-frame/dialog-frame";
import { DialogPanel } from "@avazal/ui/components/dialog-frame/dialog-panel";
import { useMutation } from "@tanstack/react-query";
import { useRef } from "react";
import { failureReason } from "@/chat/composer/sending/send-failure";
import { useTasks } from "@/components/tasks/tasks-context";
import {
  deletedTaskFocus,
  type TaskDeleteTarget,
} from "@/components/tasks/use-task-delete";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { keysOf } from "@/tasks/filters/field-keys";

export function DeleteTaskDialog({
  onClose,
  onDelete,
  onDeleted,
  target,
}: {
  readonly onClose: () => void;
  readonly onDeleted: (itemId: ExternalId) => void;
  readonly onDelete: (itemId: ExternalId) => Promise<void>;
  readonly target: TaskDeleteTarget;
}) {
  const { nameOf, source } = useTasks("nameOf", "source");
  const removed = useRef(false);
  const cancel = useRef<HTMLButtonElement | null>(null);
  const titleField = fieldWithRole(source.fields, "title");
  const title =
    titleField === undefined
      ? "Untitled"
      : (keysOf(target.task.values[titleField.id], titleField, nameOf)[0]
          ?.label ?? "Untitled");
  const remove = useMutation({
    meta: INLINE_ERRORS,
    mutationFn: () => onDelete(target.task.id),
    onSuccess: () => {
      removed.current = true;
      onClose();
    },
  });
  return (
    <DialogPanel
      description="This issue will be deleted for everyone in Slack. This can't be undone."
      finalFocus={() => {
        if (removed.current) {
          onDeleted(target.task.id);
          return deletedTaskFocus(target);
        }
        return target.origin;
      }}
      initialFocus={() => cancel.current}
      onClose={onClose}
      pending={remove.isPending}
      title="Delete issue?"
      width="confirm"
    >
      <div className="rounded-md bg-alpha-4 px-3 py-2 text-ink text-label leading-4.5">
        {title}
      </div>
      {remove.isError ? (
        <DialogFrame.Failure
          reason={failureReason(remove.error, "Slack")}
          title="Couldn't delete the issue"
        />
      ) : null}
      <div
        ref={(node) => {
          cancel.current = node?.querySelector("button") ?? null;
        }}
      >
        <DialogFooter
          label="Delete issue"
          onCancel={onClose}
          onConfirm={() => remove.mutate()}
          pending={remove.isPending}
          pendingLabel="Deleting…"
          tone="destructive"
        />
      </div>
    </DialogPanel>
  );
}
