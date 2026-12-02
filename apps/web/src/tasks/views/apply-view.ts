import { Filter, isComplete } from "@avazal/schema/filters/filter";
import { matchesFilter } from "@avazal/schema/filters/matches-filter";
import {
  fieldWithRole,
  type Task,
  type TaskField,
  type TaskSource,
  type TaskView,
} from "@avazal/schema/tasks/tasks";
import { Schema } from "effect";
import {
  groupFieldOf,
  groupKeyOf,
  noGroupLabel,
  parseGroupBy,
} from "@/tasks/agents/agent-group";
import type { DoneHolds } from "@/tasks/done-holds";
import {
  compareKeys,
  type FieldKey,
  keysOf,
  type NameOf,
} from "@/tasks/filters/field-keys";
import { bySlackPosition, bySorts, newestFirst } from "@/tasks/task-order";
import {
  DUE_WINDOW_LABELS,
  DUE_WINDOWS,
  dueWindowOf,
} from "@/tasks/views/due-windows";
import type { ViewTab } from "@/tasks/views/list-views";
import { inTabSection, tabFilters, withViewer } from "@/tasks/views/tab-filter";

interface TaskGroup {
  readonly collapsed: boolean;
  readonly detail: string | null;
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
  readonly today: string;
  readonly view: TaskView;
}

const NO_HOLDS: DoneHolds = new Map();

const sameFilter = Schema.equivalence(Filter);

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

const byKey = (left: Bucket, right: Bucket) => compareKeys(left.key, right.key);

const columnOrder = (source: TaskSource, tab: ViewTab) => {
  const columns = tab.slack?.columns ?? [];
  const order = new Map(
    source.fields.map((field, index) => [field.id, columns.length + index])
  );
  for (const [index, column] of columns.entries()) {
    order.set(column.fieldId, index);
  }
  const rank = (field: TaskField) => order.get(field.id) ?? 0;
  return source.fields.toSorted((left, right) => rank(left) - rank(right));
};

export function applyView(input: ApplyInput): AppliedView {
  const { holds, me, nameOf, search, source, tab, tabs, today, view } = input;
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
  const hidden = new Set(view.hidden);
  const fields = ordered.filter(
    (field) => field.role === "title" || !hidden.has(field.id)
  );
  const needle = search.trim().toLowerCase();
  const passes = (filters: readonly Filter[]) => (task: Task) =>
    filters.every((filter) => {
      const field = byId.get(
        parseGroupBy(filter.fieldId).fieldId ?? filter.fieldId
      );
      return (
        field === undefined ||
        !isComplete(filter) ||
        matchesFilter(withViewer(filter, me).op, keys(task, field))
      );
    });
  const searched = (task: Task) =>
    needle === "" ||
    fields.some((field) =>
      keys(task, field).some((key) => key.label.toLowerCase().includes(needle))
    );
  /* The open view carries its Slack filters as chips; other tabs count with their own Slack filters plus what was added here. */
  const added = view.filters.filter(
    (filter) =>
      !(tab.slack?.filters ?? []).some((own) => sameFilter(own, filter))
  );
  const activeFilters = passes(view.filters);
  const matches = (task: Task) => activeFilters(task) && searched(task);
  const counted = (candidate: ViewTab) => {
    const section = inTabSection(candidate, doneField, NO_HOLDS);
    const own = passes(
      candidate.id === tab.id ? view.filters : tabFilters(candidate, me)
    );
    const extra = passes(candidate.id === tab.id ? [] : added);
    return (task: Task) =>
      section(task) && own(task) && extra(task) && searched(task);
  };
  const counts = new Map(
    tabs.map((candidate) => {
      const member = counted(candidate);
      let count = 0;
      for (const task of source.tasks) {
        if (member(task)) {
          count += 1;
        }
      }
      return [candidate.id, count] as const;
    })
  );
  const apiIndex = new Map(source.tasks.map((task, index) => [task.id, index]));
  const total = source.tasks.filter(inTabSection(tab, doneField, holds));
  const natural =
    tab.preset === "completed"
      ? newestFirst(holds)
      : bySlackPosition(tab.slack?.id ?? null, apiIndex);
  const explicit = bySorts(view.sorts, firstKey);
  const shown = total
    .filter((task) => matches(task) || holds.has(task.id))
    .sort((left, right) => explicit(left, right) || natural(left, right));
  const collapsed = new Set(view.collapsed);
  const group = (
    key: string | null,
    label: string,
    tasks: readonly Task[],
    detail: string | null = null
  ): TaskGroup => ({
    key,
    label,
    detail,
    tasks,
    collapsed: collapsed.has(key ?? ""),
  });
  const groupField = groupFieldOf(source.fields, view.groupBy);
  const dueField =
    view.groupBy === DUE_WINDOWS
      ? fieldWithRole(source.fields, "due")
      : undefined;
  const byField = (field: TaskField) =>
    bucketsOf(shown, (task) => groupKeyOf(keys(task, field), view.groupBy))
      .toSorted(byKey)
      .map((bucket) =>
        group(
          bucket.key?.id ?? null,
          bucket.key?.label ?? noGroupLabel(field, view.groupBy),
          bucket.tasks,
          bucket.key?.detail || null
        )
      );
  const byDueWindow = (field: TaskField) =>
    Object.entries(DUE_WINDOW_LABELS).flatMap(([window, label]) => {
      const tasks = shown.filter(
        (task) => dueWindowOf(task.values[field.id], today) === window
      );
      return tasks.length === 0 ? [] : [group(window, label, tasks)];
    });
  const groups = (() => {
    if (dueField !== undefined) {
      return byDueWindow(dueField);
    }
    return groupField === undefined
      ? [group(null, source.title, shown)]
      : byField(groupField);
  })();
  const everything = source.tasks.length;
  return {
    counts,
    fields,
    grouped: groupField !== undefined || dueField !== undefined,
    groups,
    hiddenFields: ordered.filter((field) => hidden.has(field.id)),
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
