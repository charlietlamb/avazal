import {
  fieldWithRole,
  type Task,
  type TaskField,
  type TaskSource,
  type TaskView,
} from "@avazal/schema/tasks";
import type { DoneHolds } from "@/tasks/done-holds";
import {
  compareKeys,
  type FieldKey,
  keysOf,
  type NameOf,
} from "@/tasks/field-keys";
import { matchesFilter } from "@/tasks/filter-match";
import type { ViewTab } from "@/tasks/list-views";
import { inTabSection, tabFilters } from "@/tasks/tab-filter";
import { bySlackPosition, bySorts, newestFirst } from "@/tasks/task-order";

interface TaskGroup {
  readonly collapsed: boolean;
  readonly key: string | null;
  readonly label: string;
  readonly tasks: readonly Task[];
}

export interface AppliedView {
  readonly counts: ReadonlyMap<string, number>;
  readonly fields: readonly TaskField[];
  readonly grouped: boolean;
  readonly groups: readonly TaskGroup[];
  readonly hiddenFields: readonly TaskField[];
  readonly nothingOpen: boolean;
  readonly ordered: readonly Task[];
  readonly shown: number;
  readonly total: number;
}

export interface ApplyInput {
  readonly holds: DoneHolds;
  readonly me: string | null;
  readonly nameOf: NameOf;
  readonly search: string;
  readonly source: TaskSource;
  readonly tab: ViewTab;
  readonly tabs: readonly ViewTab[];
  readonly view: TaskView;
}

const NO_HOLDS: DoneHolds = new Map();

interface Bucket {
  readonly key: FieldKey | undefined;
  readonly tasks: Task[];
}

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

const columnOrder = (source: TaskSource, tab: ViewTab) => {
  const order = new Map(
    (tab.slack?.columns ?? []).map((column, index) => [column.fieldId, index])
  );
  const rank = (field: TaskField) =>
    order.get(field.id) ?? source.fields.indexOf(field) + order.size;
  return source.fields.toSorted((left, right) => rank(left) - rank(right));
};

export function applyView(input: ApplyInput): AppliedView {
  const { holds, me, nameOf, search, source, tab, tabs, view } = input;
  const byId = new Map(source.fields.map((field) => [field.id, field]));
  const doneField = fieldWithRole(source.fields, "done");
  const keys = (task: Task, field: TaskField) =>
    keysOf(task.values[field.id], field, nameOf);
  const firstKey = (task: Task, fieldId: string) => {
    const field = byId.get(fieldId);
    return field === undefined ? undefined : keys(task, field)[0];
  };
  const ordered = columnOrder(source, tab).filter(
    (field) => field.role !== "done"
  );
  const fields = ordered.filter(
    (field) => field.role === "title" || !view.hidden.includes(field.id)
  );
  const needle = search.trim().toLowerCase();
  const matches = (task: Task) =>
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
  const inTab = (candidate: ViewTab, held: DoneHolds) => {
    const section = inTabSection(candidate, doneField, held);
    const filters = tabFilters(candidate, me);
    return (task: Task) =>
      section(task) &&
      filters.every((filter) => {
        const field = byId.get(filter.fieldId);
        return (
          field === undefined || matchesFilter(filter.op, keys(task, field))
        );
      });
  };
  const counts = new Map(
    tabs.map((candidate) => {
      const member = inTab(candidate, NO_HOLDS);
      return [
        candidate.id,
        source.tasks.filter((task) => member(task) && matches(task)).length,
      ] as const;
    })
  );
  const apiIndex = new Map(source.tasks.map((task, index) => [task.id, index]));
  const member = inTab(tab, holds);
  const total = source.tasks.filter(member);
  const natural =
    tab.preset === "completed"
      ? newestFirst(holds)
      : bySlackPosition(tab.slack?.id ?? null, apiIndex);
  const shown = total
    .filter((task) => matches(task) || holds.has(task.id))
    .toSorted(natural)
    .toSorted(bySorts(view.sorts, firstKey));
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
      ? [group(null, source.title, shown)]
      : bucketsOf(shown, (task) => keys(task, groupField)[0])
          .toSorted(groupField.type._tag === "Person" ? byPresence : byKey)
          .map((bucket) =>
            group(
              bucket.key?.id ?? null,
              bucket.key?.label ?? `No ${groupField.name.toLowerCase()}`,
              bucket.tasks
            )
          );
  const everything = source.tasks.length;
  return {
    counts,
    fields,
    grouped: groupField !== undefined,
    groups,
    hiddenFields: ordered.filter((field) => view.hidden.includes(field.id)),
    nothingOpen:
      tab.preset === "open" &&
      shown.length === 0 &&
      everything > 0 &&
      view.filters.length === 0 &&
      needle === "",
    ordered: groups.flatMap((entry) => (entry.collapsed ? [] : entry.tasks)),
    shown: shown.length,
    total: total.length,
  };
}
