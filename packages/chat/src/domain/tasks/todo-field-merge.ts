import type {
  ListView,
  ListViewColumn,
  Task,
  TaskField,
  TaskSource,
} from "@avazal/schema/tasks/tasks";
import { todoFieldKey } from "@avazal/schema/tasks/todo-fields";
import {
  type FieldActor,
  isSyncedToSlack,
  slackFieldOf,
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

const mergeView = (
  view: ListView,
  fields: readonly TodoField[],
  copying: ReadonlySet<string>
): ListView => ({
  ...view,
  columns: placed<ListViewColumn>(
    view.columns.filter((column) => !copying.has(column.fieldId)),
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

const withCopied = (
  tasks: readonly Task[],
  fields: readonly TodoField[]
): readonly Task[] => {
  const copying = fields.flatMap((field) =>
    field.slackColumnId === null
      ? []
      : [[todoFieldKey(field.id), field.slackColumnId] as const]
  );
  return copying.length === 0
    ? tasks
    : tasks.map((task) => ({
        ...task,
        values: {
          ...Object.fromEntries(
            copying.flatMap(([key, columnId]) => {
              const copied = task.values[columnId];
              return copied === undefined ? [] : [[key, copied] as const];
            })
          ),
          ...task.values,
        },
      }));
};

export const mergeTodoFields = (
  source: TaskSource,
  fields: readonly TodoField[],
  values: TodoValues,
  actor: FieldActor
): TaskSource => {
  const own = fields.filter((field) => !isSyncedToSlack(field));
  const linked = new Map(
    fields.flatMap((field) =>
      field.slackColumnId !== null && isSyncedToSlack(field)
        ? [[field.slackColumnId, field] as const]
        : []
    )
  );
  const copying = new Set(own.flatMap((field) => field.slackColumnId ?? []));
  const columns = source.fields
    .filter((field) => !copying.has(field.id))
    .map((field) => slackFieldOf(field, linked.get(field.id), actor));
  return {
    ...source,
    fields: placed<TaskField>(
      columns,
      (field) => field.id,
      own,
      (field) => taskFieldOf(field, actor)
    ),
    views: source.views.map((view) => mergeView(view, own, copying)),
    tasks: withCopied(withTodoValues(source.tasks, values), own),
  };
};
