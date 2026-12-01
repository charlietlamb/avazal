import type { TaskField, TaskSource } from "@avazal/schema/tasks/tasks";
import {
  type NewTodoField,
  todoFieldKey,
  todoFieldType,
} from "@avazal/schema/tasks/todo-fields";
import type { SurfacesBackend } from "@/chat/surfaces/surfaces-backend";
import { later } from "@/components/dev/settle";
import { ApiError } from "@/lib/network/api";
import { replaceById } from "@/lib/replace-by-id";
import { fieldAfter } from "@/tasks/fields/todo-fields";

type FieldMethods = Pick<
  SurfacesBackend,
  "createField" | "deleteField" | "setFieldViews" | "updateField"
>;

export interface SourceStore {
  readonly read: () => TaskSource;
  readonly write: (source: TaskSource) => void;
}

const LATENCY_MS = 150;
const NOT_FOUND = 404;
const REJECTED = 422;
const FAIL = /fail/i;

export const fixtureTodoField = (
  id: string,
  field: NewTodoField,
  manageable = true
): TaskField => ({
  id: todoFieldKey(id),
  name: field.name,
  type: todoFieldType(field),
  role: null,
  editable: true,
  system: false,
  origin: "avazal",
  sync: null,
  visibility: {
    byDefault: field.showIn === "all",
    views:
      field.showIn === "all"
        ? {}
        : Object.fromEntries(field.showIn.map((viewId) => [viewId, true])),
  },
  manageable,
});

const fixtureFieldId = (index: number) =>
  `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`;

export const fixtureFields = ({ read, write }: SourceStore): FieldMethods => {
  const reply = <T>(value: () => T) => later(value, LATENCY_MS);
  let created = 0;
  const change = (fieldId: string, next: (field: TaskField) => TaskField) => {
    const source = read();
    const field = source.fields.find((entry) => entry.id === fieldId);
    if (field === undefined) {
      throw new ApiError("fields", NOT_FOUND, { _tag: "FieldNotFound" });
    }
    const saved = next(field);
    write({
      ...source,
      fields: replaceById(source.fields, fieldId, () => saved),
    });
    return saved;
  };
  return {
    createField: (_conversationId, _fileId, input) =>
      reply(() => {
        if (FAIL.test(input.name)) {
          throw new ApiError("fields", REJECTED, {
            _tag: "ChatRejected",
            reason: "Avazal didn't save that field.",
          });
        }
        created += 1;
        const field = fixtureTodoField(fixtureFieldId(created), input);
        const source = read();
        write({ ...source, fields: [...source.fields, field] });
        return field;
      }),
    updateField: (_conversationId, _fileId, fieldId, patch) =>
      reply(() =>
        change(fieldId, (field) => fieldAfter(field, { patch, views: [] }))
      ),
    setFieldViews: (_conversationId, _fileId, fieldId, views) =>
      reply(() =>
        change(fieldId, (field) => fieldAfter(field, { patch: {}, views }))
      ),
    deleteField: (_conversationId, _fileId, fieldId) =>
      reply(() => {
        const source = read();
        write({
          ...source,
          fields: source.fields.filter((field) => field.id !== fieldId),
        });
      }),
  };
};
