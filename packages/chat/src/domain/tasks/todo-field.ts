import {
  type FieldSync,
  type FieldType,
  type FieldValue,
  isShownIn,
  type TaskField,
  TaskFieldId,
} from "@avazal/schema/tasks/tasks";
import { todoFieldKey } from "@avazal/schema/tasks/todo-fields";
import type { WorkItemId } from "@avazal/schema/tasks/work";

export type TodoValues = ReadonlyMap<
  WorkItemId,
  Readonly<Record<string, FieldValue>>
>;

export interface TodoFieldDefinition {
  readonly name: string;
  readonly type: FieldType;
}

export interface TodoField extends TodoFieldDefinition {
  readonly afterFieldId: string | null;
  readonly createdByUserId: string;
  readonly defaultVisible: boolean;
  readonly id: string;
  readonly slackColumnId: string | null;
  readonly sync: FieldSync | null;
  readonly views: Readonly<Record<string, boolean>>;
}

export interface FieldActor {
  readonly listOwner: boolean;
  readonly userId: string;
}

export const canManageField = (
  field: Pick<TodoField, "createdByUserId"> | undefined,
  actor: FieldActor
) => actor.listOwner || field?.createdByUserId === actor.userId;

export const isSyncedToSlack = (field: TodoField) =>
  field.slackColumnId !== null && field.sync === null;

export const isSlackTextColumn = (field: TaskField) =>
  field.origin === "source" &&
  field.type._tag === "Text" &&
  field.editable &&
  !field.system &&
  field.role === null;

const visibilityOf = (field: TodoField) => ({
  byDefault: field.defaultVisible,
  views: field.views,
});

export const taskFieldOf = (
  field: TodoField,
  actor: FieldActor
): TaskField => ({
  id: TaskFieldId.make(todoFieldKey(field.id)),
  name: field.name,
  type: field.type,
  role: null,
  editable: true,
  system: false,
  origin: "avazal",
  sync: field.sync,
  visibility: visibilityOf(field),
  manageable: canManageField(field, actor),
});

export const slackFieldOf = (
  column: TaskField,
  linked: TodoField | undefined,
  actor: FieldActor
): TaskField =>
  isSlackTextColumn(column)
    ? { ...column, manageable: canManageField(linked, actor) }
    : column;

export const visibleIn = (field: TodoField, viewId: string) =>
  isShownIn(visibilityOf(field), viewId);

export const nameTaken = (
  name: string,
  fields: readonly { readonly id: string; readonly name: string }[],
  except?: string
) =>
  fields.some(
    (field) =>
      field.id !== except &&
      field.name.trim().toLowerCase() === name.trim().toLowerCase()
  );
