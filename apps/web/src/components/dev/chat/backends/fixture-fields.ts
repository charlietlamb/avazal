import { SlackNotDone } from "@avazal/schema/desktop/slack/slack-failure";
import type { TaskField, TaskSource } from "@avazal/schema/tasks/tasks";
import { TaskFieldId } from "@avazal/schema/tasks/tasks";
import {
  type NewTodoField,
  todoFieldKey,
  todoFieldType,
} from "@avazal/schema/tasks/todo-fields";
import type { SurfacesBackend } from "@/chat/surfaces/surfaces-backend";
import { later } from "@/components/dev/settle";
import { SlackRequestFailed } from "@/lib/desktop/ask-slack";
import { ApiError } from "@/lib/network/api";
import { replaceById } from "@/lib/replace-by-id";
import { fieldAfter } from "@/tasks/fields/todo-fields";

type FieldMethods = Pick<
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
  id: TaskFieldId.make(todoFieldKey(id)),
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
      fields: replaceById(source.fields, field.id, () => saved),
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
    ...fixtureSlackColumns({ read, write }, change),
  };
};

const COPY_MS = 700;
const COPY_CHUNK = 2;
const PARTIAL = /partial/i;

const slackRefusal = (method: string) =>
  new SlackRequestFailed(
    new SlackNotDone({ reason: "invalid_arguments", method })
  );

const fixtureSlackColumns = (
  { read, write }: SourceStore,
  change: (fieldId: string, next: (field: TaskField) => TaskField) => TaskField
): Omit<
  FieldMethods,
  "createField" | "deleteField" | "setFieldViews" | "updateField"
> => {
  const columns = new Map<string, string>();
  const partial = new Set<string>();
  let made = 0;
  const finish = (field: TaskField, columnId: string) => {
    const source = read();
    const slack: TaskField = {
      ...field,
      id: TaskFieldId.make(columnId),
      origin: "source",
      sync: null,
      visibility: undefined,
      manageable: true,
    };
    write({
      ...source,
      fields: replaceById(source.fields, field.id, () => slack),
      tasks: source.tasks.map((task) => {
        const { [field.id]: value, ...rest } = task.values;
        return value === undefined
          ? task
          : { ...task, values: { ...rest, [columnId]: value } };
      }),
    });
    return slack;
  };
  return {
    createSlackColumn: ({ name }) =>
      later(() => {
        if (FAIL.test(name)) {
          throw slackRefusal("lists.columns.create");
        }
        made += 1;
        return { id: `Col0DEV${made}`, key: `col0dev${made}` };
      }, LATENCY_MS),
    renameSlackColumn: ({ name }) =>
      later(() => {
        if (FAIL.test(name)) {
          throw slackRefusal("lists.columns.update");
        }
      }, LATENCY_MS),
    deleteSlackColumn: ({ columnId }) =>
      later(() => {
        if (
          FAIL.test(read().fields.find((f) => f.id === columnId)?.name ?? "")
        ) {
          throw slackRefusal("lists.columns.delete");
        }
      }, LATENCY_MS),
    syncFieldToSlack: (_conversationId, _fileId, fieldId, columnId) =>
      later(() => {
        const column = columnId ?? columns.get(fieldId) ?? "";
        columns.set(fieldId, column);
        const source = read();
        const field = source.fields.find((entry) => entry.id === fieldId);
        if (field === undefined) {
          throw new ApiError("fields", NOT_FOUND, { _tag: "FieldNotFound" });
        }
        const total =
          field.sync?.total ??
          source.tasks.filter((task) => task.values[fieldId] !== undefined)
            .length;
        const done = Math.min(total, (field.sync?.done ?? 0) + COPY_CHUNK);
        if (
          done === total &&
          PARTIAL.test(field.name) &&
          !partial.has(fieldId)
        ) {
          partial.add(fieldId);
          return change(fieldId, (entry) => ({
            ...entry,
            sync: { state: "partial", done: total - 1, total },
          }));
        }
        return done === total
          ? finish(field, column)
          : change(fieldId, (entry) => ({
              ...entry,
              sync: { state: "copying", done, total },
            }));
      }, COPY_MS),
  };
};
