import type {
  ListView,
  ListViewColumn,
  Task,
  TaskField,
  TaskSource,
} from "@avazal/schema/tasks/tasks";
import { todoFieldKey } from "@avazal/schema/tasks/todo-fields";
import {
  type TodoField,
  type TodoValues,
  taskFieldOf,
  visibleIn,
} from "./todo-field";

const placed = <A>(
  items: readonly A[],
  idOf: (item: A) => string,
  fields: readonly TodoField[],
  itemOf: (field: TodoField) => A
): readonly A[] => {
  const anchored = new Map<string, TodoField[]>();
  for (const field of fields) {
    const anchor = field.afterFieldId ?? "";
    anchored.set(anchor, [...(anchored.get(anchor) ?? []), field]);
  }
  const out: A[] = [];
  const seen = new Set<string>();
  const visit = (item: A) => {
    const id = idOf(item);
    if (seen.has(id)) {
      return;
    }
    seen.add(id);
    out.push(item);
    for (const field of anchored.get(id) ?? []) {
      visit(itemOf(field));
    }
  };
  items.forEach(visit);
  for (const field of fields) {
    visit(itemOf(field));
  }
  return out;
};

const mergeView = (view: ListView, fields: readonly TodoField[]): ListView => ({
  ...view,
  columns: placed<ListViewColumn>(
    view.columns,
    (column) => column.fieldId,
    fields,
    (field) => ({
      fieldId: todoFieldKey(field.id),
      visible: visibleIn(field, view.id),
    })
  ),
});

export const withTodoValues = (
  tasks: readonly Task[],
  values: TodoValues
): readonly Task[] =>
  tasks.map((task) => ({
    ...task,
    values: {
      ...task.values,
      ...(task.work === undefined ? {} : values.get(task.work.id)),
    },
  }));

export const mergeTodoFields = (
  source: TaskSource,
  fields: readonly TodoField[],
  values: TodoValues,
  actorId: string
): TaskSource =>
  fields.length === 0
    ? source
    : {
        ...source,
        fields: placed<TaskField>(
          source.fields,
          (field) => field.id,
          fields,
          (field) => taskFieldOf(field, actorId)
        ),
        views: source.views.map((view) => mergeView(view, fields)),
        tasks: withTodoValues(source.tasks, values),
      };
