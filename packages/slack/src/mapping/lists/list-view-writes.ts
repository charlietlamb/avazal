import type { ListView, TaskView } from "@avazal/schema/tasks/tasks";
import { toSlackFilter } from "./list-view-filters";

export type ListViewWrite = Pick<
  TaskView,
  "filters" | "groupBy" | "hidden" | "sorts"
>;

/* lists.views.update parameters; an empty group column clears grouping, as Slack's client does. */
export const slackViewParams = (
  columns: ListView["columns"],
  write: ListViewWrite
): Readonly<Record<string, string>> => ({
  filters: JSON.stringify(write.filters.map(toSlackFilter)),
  sorts: JSON.stringify(
    write.sorts.map((sort) => ({
      column_id: sort.fieldId,
      ascending: sort.direction === "asc",
    }))
  ),
  grouping: JSON.stringify({ group_by_column_id: write.groupBy ?? "" }),
  ...(columns.length === 0
    ? {}
    : {
        columns: JSON.stringify(
          columns.map((column) => ({
            id: column.fieldId,
            visible: !write.hidden.includes(column.fieldId),
          }))
        ),
      }),
});
