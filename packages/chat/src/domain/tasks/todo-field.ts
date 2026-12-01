import type {
  FieldSync,
  FieldType,
  FieldValue,
  TaskField,
} from "@avazal/schema/tasks/tasks";
import {
  type NewTodoField,
  type TodoFieldKind,
  todoFieldKey,
} from "@avazal/schema/tasks/todo-fields";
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

export const taskFieldOf = (field: TodoField): TaskField => ({
  id: todoFieldKey(field.id),
  name: field.name,
  type: field.type,
  role: null,
  editable: true,
  system: false,
  origin: field.slackColumnId === null ? "avazal" : "source",
  sync: field.sync,
});

export const visibleIn = (field: TodoField, viewId: string) =>
  field.views[viewId] ?? field.defaultVisible;

const RATING_MAX = 5;

const TYPE_OF: Readonly<
  Record<TodoFieldKind, (input: NewTodoField) => FieldType>
> = {
  text: () => ({ _tag: "Text" }),
  number: () => ({ _tag: "Number" }),
  select: ({ multi, options }) => ({
    _tag: "Choice",
    variant: "select",
    multi,
    options: options.map((label, index) => ({
      id: `opt${index + 1}`,
      label,
      color: null,
      group: null,
    })),
  }),
  person: ({ multi }) => ({ _tag: "Person", multi }),
  date: () => ({ _tag: "Date" }),
  checkbox: () => ({ _tag: "Checkbox" }),
  link: () => ({ _tag: "Link" }),
  email: () => ({ _tag: "Contact", kind: "email" }),
  rating: () => ({ _tag: "Rating", max: RATING_MAX }),
  agent: () => ({ _tag: "Agent" }),
};

export const todoFieldType = (input: NewTodoField) =>
  TYPE_OF[input.kind](input);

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
