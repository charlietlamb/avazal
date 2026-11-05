import {
  fieldWithRole,
  type Task,
  type TaskField,
  type TaskSort,
  type TaskSource,
  type TaskView,
} from "@avazal/schema/tasks";
import { isCompletedOpen } from "@/tasks/completed-section";
import { type DoneHolds, sectionOf, updatedRank } from "@/tasks/done-holds";
import {
  compareKeys,
  type FieldKey,
  keysOf,
  type NameOf,
} from "@/tasks/field-keys";
import { matchesFilter } from "@/tasks/filter-match";
import { isTaskDone } from "@/tasks/task-done";

interface TaskGroup {
  readonly collapsed: boolean;
  readonly key: string | null;
  readonly label: string;
  readonly tasks: readonly Task[];
}

interface CompletedSection {
  readonly forced: boolean;
  readonly open: boolean;
  readonly tasks: readonly Task[];
}

export interface AppliedView {
  readonly completed: CompletedSection | null;
  readonly done: number;
  readonly fields: readonly TaskField[];
  readonly grouped: boolean;
  readonly groups: readonly TaskGroup[];
  readonly open: number;
  readonly ordered: readonly Task[];
  readonly shown: number;
  readonly total: number;
}

interface Bucket {
  readonly key: FieldKey | undefined;
  readonly tasks: Task[];
}

const NO_HOLDS: DoneHolds = new Map();

const bucketsOf = (
  tasks: readonly Task[],
  keyOf: (task: Task) => FieldKey | undefined
) => {
  const buckets = new Map<string, Bucket>();
  for (const task of tasks) {
    const key = keyOf(task);
    const id = key?.id ?? "";
    const bucket = buckets.get(id) ?? { key, tasks: [] };
    bucket.tasks.push(task);
    buckets.set(id, bucket);
  }
  return [...buckets.values()];
};

const byPresence = (left: Bucket, right: Bucket) =>
  Number(left.key === undefined) - Number(right.key === undefined);

const byKey = (left: Bucket, right: Bucket) => compareKeys(left.key, right.key);

export function applyView(
  source: TaskSource,
  view: TaskView,
  search: string,
  nameOf: NameOf,
  holds: DoneHolds = NO_HOLDS
): AppliedView {
  const byId = new Map(source.fields.map((field) => [field.id, field]));
  const doneField = fieldWithRole(source.fields, "done");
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
      return field === undefined || matchesFilter(filter.op, keys(task, field));
    }) &&
    (needle === "" ||
      fields.some((field) =>
        keys(task, field).some((key) =>
          key.label.toLowerCase().includes(needle)
        )
      ));
  const bySorts = (sorts: readonly TaskSort[]) => (left: Task, right: Task) => {
    for (const sort of sorts) {
      const leftKey = firstKey(left, sort.fieldId);
      const rightKey = firstKey(right, sort.fieldId);
      const order = compareKeys(leftKey, rightKey);
      if (order !== 0) {
        const empty = leftKey === undefined || rightKey === undefined;
        return sort.direction === "asc" || empty ? order : -order;
      }
    }
    return 0;
  };

  const shown = source.tasks
    .filter((task) => passes(task) || holds.has(task.id))
    .toSorted(bySorts(view.sorts));
  const isDone = (task: Task) => sectionOf(task, doneField, holds) === "done";
  const openTasks = shown.filter((task) => !isDone(task));
  const doneTasks =
    doneField === undefined
      ? []
      : shown
          .filter(isDone)
          .toSorted(
            (left, right) =>
              updatedRank(right, holds) - updatedRank(left, holds)
          );
  const group = (
    key: string | null,
    label: string,
    tasks: readonly Task[]
  ): TaskGroup => ({
    key,
    label,
    tasks,
    collapsed: view.collapsed.includes(key ?? ""),
  });
  const groupField = view.groupBy === null ? undefined : byId.get(view.groupBy);
  const groups =
    groupField === undefined
      ? [group(null, source.title, openTasks)]
      : bucketsOf(openTasks, (task) => keys(task, groupField)[0])
          .toSorted(groupField.type._tag === "Person" ? byPresence : byKey)
          .map((bucket) =>
            group(
              bucket.key?.id ?? null,
              bucket.key?.label ?? `No ${groupField.name.toLowerCase()}`,
              bucket.tasks
            )
          );
  const forced = openTasks.length === 0 && doneTasks.length > 0;
  const actuallyDone = source.tasks.filter((task) =>
    isTaskDone(task, doneField)
  ).length;
  return {
    completed:
      doneField === undefined
        ? null
        : {
            forced,
            open: forced || isCompletedOpen(view),
            tasks: doneTasks,
          },
    done: actuallyDone,
    fields,
    grouped: groupField !== undefined,
    groups,
    open: source.tasks.length - actuallyDone,
    ordered: [...groups.flatMap((entry) => entry.tasks), ...doneTasks],
    shown: shown.length,
    total: source.tasks.length,
  };
}
