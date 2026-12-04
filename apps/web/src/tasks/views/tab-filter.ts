import type { Filter } from "@avazal/contracts/filters/filter";
import { type Task, type TaskField, VIEWER } from "@avazal/schema/tasks/tasks";
import { type DoneHolds, sectionOf } from "@/tasks/done-holds";
import { isArchived, type ViewTab } from "@/tasks/views/list-views";

export const withViewer = (filter: Filter, me: string | null): Filter =>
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
    if (isArchived(task) || tab.preset === "archived") {
      return isArchived(task) && tab.preset === "archived";
    }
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
