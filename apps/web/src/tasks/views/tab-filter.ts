import {
  type Task,
  type TaskField,
  type TaskFilter,
  VIEWER,
} from "@avazal/schema/tasks/tasks";
import { type DoneHolds, sectionOf } from "@/tasks/done-holds";
import type { ViewTab } from "@/tasks/views/list-views";

export const withViewer = (
  filter: TaskFilter,
  me: string | null
): TaskFilter =>
  filter.op._tag === "Is" || filter.op._tag === "IsNot"
    ? {
        ...filter,
        op: {
          ...filter.op,
          values: filter.op.values.map((value) =>
            value === VIEWER ? (me ?? value) : value
          ),
        },
      }
    : filter;

export const tabFilters = (tab: ViewTab, me: string | null) =>
  (tab.slack?.filters ?? []).map((filter) => withViewer(filter, me));

export const inTabSection =
  (tab: ViewTab, doneField: TaskField | undefined, holds: DoneHolds) =>
  (task: Task) => {
    const done = sectionOf(task, doneField, holds) === "done";
    switch (tab.preset) {
      case "open":
        return !done;
      case "completed":
        return done;
      case "all":
        return true;
      default:
        return (tab.slack?.showCompleted ?? true) || !done;
    }
  };
