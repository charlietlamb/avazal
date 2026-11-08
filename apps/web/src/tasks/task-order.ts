import type { Task, TaskSort } from "@avazal/schema/tasks/tasks";
import { type DoneHolds, updatedRank } from "@/tasks/done-holds";
import { compareKeys, type FieldKey } from "@/tasks/filters/field-keys";

type FirstKey = (task: Task, fieldId: string) => FieldKey | undefined;

const positionOf = (task: Task, viewId: string | null) =>
  (viewId === null ? undefined : task.viewPositions[viewId]) ?? task.position;

/* Slack shows rows by the view's position, then the list's, low to high; rows without one keep the API's order after them. */
export const bySlackPosition =
  (viewId: string | null, apiIndex: ReadonlyMap<string, number>) =>
  (left: Task, right: Task) => {
    const a = positionOf(left, viewId);
    const b = positionOf(right, viewId);
    if (a !== null && b !== null && a !== b) {
      return a - b;
    }
    if ((a === null) !== (b === null)) {
      return a === null ? 1 : -1;
    }
    return (apiIndex.get(left.id) ?? 0) - (apiIndex.get(right.id) ?? 0);
  };

export const newestFirst = (holds: DoneHolds) => (left: Task, right: Task) =>
  updatedRank(right, holds) - updatedRank(left, holds);

export const bySorts =
  (sorts: readonly TaskSort[], firstKey: FirstKey) =>
  (left: Task, right: Task) => {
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
