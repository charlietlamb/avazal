import {
  type FieldSync,
  type FieldType,
  type FieldValue,
  isShownIn,
  type TaskField,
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

export const canManageField = (field: TodoField, actorId: string) =>
  field.createdByUserId === actorId;

const visibilityOf = (field: TodoField) => ({
  byDefault: field.defaultVisible,
  views: field.views,
});

export const taskFieldOf = (field: TodoField, actorId: string): TaskField => ({
  id: todoFieldKey(field.id),
  name: field.name,
  type: field.type,
  role: null,
  editable: true,
  system: false,
  origin: field.slackColumnId === null ? "avazal" : "source",
  sync: field.sync,
  visibility: visibilityOf(field),
  manageable: canManageField(field, actorId),
});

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
