import type { ExternalId } from "@avazal/schema/chat/ids";
import type { Task, TaskField } from "@avazal/schema/tasks/tasks";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  attachmentStore,
  clearAttachments,
  removeAttachments,
} from "@/chat/composer/attachments/attachment-store";
import { useComposerUploads } from "@/chat/composer/attachments/use-composer-uploads";
import { rejectionOf } from "@/chat/surfaces/surface-errors";
import { useTasks } from "@/components/tasks/tasks-context";
import { showTodoToast } from "@/components/tasks/todo-toast";

const NO_FILES_FIELD = "This list has no field that can hold files";

const filesFieldOf = (fields: readonly TaskField[]) => {
  const editable = fields.filter((field) => field.editable);
  return (
    editable.find(
      (field) => field.type._tag === "Ref" && field.type.accepts === "file"
    ) ??
    editable.find((field) => field.type._tag === "Text" && field.role === null)
  );
};

const attachReason = (error: unknown) =>
  rejectionOf(error)?.reason ?? "Couldn't attach";

export function useTaskFiles(task: Task) {
  const { attachFiles, conversation, source } = useTasks(
    "attachFiles",
    "conversation",
    "source"
  );
  const field = filesFieldOf(source.fields);
  const [store] = useState(() => attachmentStore());
  const uploads = useComposerUploads(conversation.workspaceId, store);
  const pending = useSyncExternalStore(store.subscribe, store.get, store.get);
  const sending = useRef(false);

  useEffect(() => () => clearAttachments(store), [store]);

  useEffect(() => {
    if (
      field === undefined ||
      sending.current ||
      pending.some((attachment) => attachment.state._tag === "Uploading")
    ) {
      return;
    }
    const ready = new Map<string, ExternalId>(
      pending.flatMap((attachment) =>
        attachment.state._tag === "Uploaded"
          ? [[attachment.id, attachment.state.file.fileId]]
          : []
      )
    );
    const [first, ...rest] = ready.values();
    if (first === undefined) {
      return;
    }
    sending.current = true;
    attachFiles({
      itemId: task.id,
      fieldId: field.id,
      fileIds: [first, ...rest],
    }).then(
      () => {
        sending.current = false;
        removeAttachments(store, (attachment) => ready.has(attachment.id));
      },
      (error: unknown) => {
        sending.current = false;
        store.set((current) =>
          current.map((attachment) =>
            ready.has(attachment.id)
              ? {
                  ...attachment,
                  state: { _tag: "Failed", reason: attachReason(error) },
                }
              : attachment
          )
        );
      }
    );
  }, [attachFiles, field, pending, store, task.id]);

  return {
    add: (files: readonly File[]) => {
      if (files.length === 0) {
        return;
      }
      if (field === undefined) {
        showTodoToast({ id: "todo:files", title: NO_FILES_FIELD });
        return;
      }
      uploads.attach(files);
    },
    field,
    pending,
    remove: uploads.remove,
    retry: uploads.retry,
  };
}

export type TaskFiles = ReturnType<typeof useTaskFiles>;
