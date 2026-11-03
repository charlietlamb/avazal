import type {
  FilterOp,
  Task,
  TaskField,
  TaskSort,
  TaskSource,
  TaskView,
} from "@avazal/schema/tasks";
import {
  compareKeys,
  type FieldKey,
  keysOf,
  type NameOf,
} from "@/tasks/field-keys";

export interface TaskGroup {
  readonly collapsed: boolean;
  readonly key: string | null;
  readonly label: string;
  readonly tasks: readonly Task[];
}

export interface AppliedView {
  readonly fields: readonly TaskField[];
  readonly groups: readonly TaskGroup[];
  readonly shown: number;
  readonly total: number;
}

const matches = (op: FilterOp, keys: readonly FieldKey[]): boolean => {
  switch (op._tag) {
    case "Is":
      return keys.some((key) => op.values.includes(key.id));
    case "IsNot":
      return !keys.some((key) => op.values.includes(key.id));
    case "Contains": {
      const needle = op.text.toLowerCase();
      return keys.some((key) => key.label.toLowerCase().includes(needle));
    }
    case "Empty":
      return keys.length === 0;
    case "NotEmpty":
      return keys.length > 0;
    case "Before":
      return keys.some((key) => key.id < op.date);
    case "After":
      return keys.some((key) => key.id > op.date);
    default:
      return true;
  }
};

export function applyView(
  source: TaskSource,
  view: TaskView,
  search: string,
  nameOf: NameOf
): AppliedView {
  const byId = new Map(source.fields.map((field) => [field.id, field]));
  const keys = (task: Task, field: TaskField) =>
    keysOf(task.values[field.id], field, nameOf);
  const firstKey = (task: Task, fieldId: string) => {
    const field = byId.get(fieldId);
    return field === undefined ? undefined : keys(task, field)[0];
  };

  const fields = source.fields.filter(
    (field) =>
      field.role === "title" ||
      (field.role !== "done" && !view.hidden.includes(field.id))
  );
  const needle = search.trim().toLowerCase();
  const passes = (task: Task) =>
    view.filters.every((filter) => {
      const field = byId.get(filter.fieldId);
      return field === undefined || matches(filter.op, keys(task, field));
    }) &&
    (needle === "" ||
      fields.some((field) =>
        keys(task, field).some((key) =>
          key.label.toLowerCase().includes(needle)
        )
      ));
  const bySorts = (sorts: readonly TaskSort[]) => (left: Task, right: Task) => {
    for (const sort of sorts) {
      const order = compareKeys(
        firstKey(left, sort.fieldId),
        firstKey(right, sort.fieldId)
      );
      if (order !== 0) {
        return sort.direction === "asc" ? order : -order;
      }
    }
    return 0;
  };

  const shown = source.tasks.filter(passes).toSorted(bySorts(view.sorts));
  const groupField = view.groupBy === null ? undefined : byId.get(view.groupBy);
  const group = (
    key: string | null,
    label: string,
    tasks: readonly Task[]
  ) => ({
    key,
    label,
    tasks,
    collapsed: view.collapsed.includes(key ?? ""),
  });
  if (groupField === undefined) {
    return {
      fields,
      groups: [group(null, source.title, shown)],
      shown: shown.length,
      total: source.tasks.length,
    };
  }
  const buckets = new Map<
    string,
    { key: FieldKey | undefined; tasks: Task[] }
  >();
  for (const task of shown) {
    const key = keys(task, groupField)[0];
    const id = key?.id ?? "";
    const bucket = buckets.get(id) ?? { key, tasks: [] };
    bucket.tasks.push(task);
    buckets.set(id, bucket);
  }
  return {
    fields,
    groups: [...buckets.values()]
      .toSorted((left, right) => compareKeys(left.key, right.key))
      .map((bucket) =>
        group(
          bucket.key?.id ?? null,
          bucket.key?.label ?? `No ${groupField.name.toLowerCase()}`,
          bucket.tasks
        )
      ),
    shown: shown.length,
    total: source.tasks.length,
  };
}
