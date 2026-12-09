import type { TaskField } from "@avazal/schema/tasks/tasks";
import type { SurfacesBackend } from "@/chat/surfaces/surfaces-backend";
import { TaskWriteBlocked } from "@/tasks/api/task-write-blocked";
import type { TaskSourceKey } from "@/tasks/api/tasks-queries";
import {
  type FieldChange,
  isSlackField,
  type NewField,
} from "@/tasks/fields/todo-fields";

export interface FieldSave extends FieldChange {
  readonly field: TaskField;
}

export interface SyncEvents {
  readonly column: (columnId: string) => void;
  readonly progress: (field: TaskField) => void;
}

type FieldBackend = Pick<
  SurfacesBackend,
  | "createField"
  | "createSlackColumn"
  | "deleteField"
  | "deleteSlackColumn"
  | "renameSlackColumn"
  | "setFieldViews"
  | "syncFieldToSlack"
  | "updateField"
>;

export const fieldWrites = (backend: FieldBackend, key: TaskSourceKey) => {
  const { conversationId, fileId } = key;
  const slack = () => {
    if (key.workspaceId === null) {
      throw new TaskWriteBlocked("ListNotLinked");
    }
    return { workspaceId: key.workspaceId, fileId };
  };
  const addColumn = async (name: string, viewId: string | null) => {
    if (viewId === null) {
      throw new TaskWriteBlocked("SlackViewNotSelected");
    }
    const column = await backend.createSlackColumn({
      ...slack(),
      viewId,
      name,
      type: "text",
    });
    return column.id;
  };
  const dropColumn = (columnId: string) =>
    backend.deleteSlackColumn({ ...slack(), columnId }).catch(() => undefined);
  const dropField = (fieldId: string) =>
    backend.deleteField(conversationId, fileId, fieldId).catch(() => undefined);

  const create = async ({ field, slackView }: NewField) => {
    if (slackView === null) {
      return backend.createField(conversationId, fileId, field);
    }
    const columnId = await addColumn(field.name, slackView);
    const created = await backend
      .createField(conversationId, fileId, field)
      .catch(async (error: unknown) => {
        await dropColumn(columnId);
        throw error;
      });
    return backend
      .syncFieldToSlack(conversationId, fileId, created.id, columnId)
      .catch(async (error: unknown) => {
        await Promise.all([dropField(created.id), dropColumn(columnId)]);
        throw error;
      });
  };

  const save = async ({ field, patch, views }: FieldSave) => {
    if (isSlackField(field) && patch.name !== undefined) {
      await backend.renameSlackColumn({
        ...slack(),
        columnId: field.id,
        name: patch.name,
      });
    }
    const updated =
      Object.keys(patch).length === 0
        ? field
        : await backend.updateField(conversationId, fileId, field.id, patch);
    return views.length === 0
      ? updated
      : backend.setFieldViews(conversationId, fileId, field.id, views);
  };

  const remove = async (field: TaskField) => {
    if (isSlackField(field)) {
      await backend.deleteSlackColumn({ ...slack(), columnId: field.id });
    }
    await backend.deleteField(conversationId, fileId, field.id);
  };

  const sync = async (
    field: TaskField,
    slackView: string | null,
    events: SyncEvents,
    knownColumn?: string
  ) => {
    const columnId =
      field.sync === null
        ? (knownColumn ?? (await addColumn(field.name, slackView)))
        : undefined;
    if (columnId !== undefined) {
      events.column(columnId);
    }
    let saved = await backend.syncFieldToSlack(
      conversationId,
      fileId,
      field.id,
      columnId
    );
    while (saved.sync?.state === "copying") {
      events.progress(saved);
      saved = await backend.syncFieldToSlack(conversationId, fileId, field.id);
    }
    return saved;
  };

  return { create, remove, save, sync };
};
