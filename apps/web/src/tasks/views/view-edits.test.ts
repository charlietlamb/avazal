import { describe, expect, test } from "bun:test";
import { DEFAULT_TASK_VIEW } from "@avazal/schema/tasks/tasks";
import {
  addFilter,
  clearFilters,
  groupBy,
  removeFilter,
  sortBy,
  toggleCollapsed,
  toggleFrozen,
  toggleHidden,
} from "@/tasks/views/view-edits";

describe("view edits", () => {
  test("one filter per field, replaced not stacked", () => {
    const view = [
      addFilter({ fieldId: "ColDone", op: { _tag: "Is", values: ["false"] } }),
      addFilter({ fieldId: "ColDone", op: { _tag: "Is", values: ["true"] } }),
      addFilter({ fieldId: "ColDue", op: { _tag: "Empty" } }),
    ].reduce((current, edit) => edit(current), DEFAULT_TASK_VIEW);
    expect(view.filters).toEqual([
      { fieldId: "ColDone", op: { _tag: "Is", values: ["true"] } },
      { fieldId: "ColDue", op: { _tag: "Empty" } },
    ]);
    expect(removeFilter("ColDone")(view).filters).toHaveLength(1);
    expect(clearFilters(view).filters).toEqual([]);
  });

  test("grouping resets collapsed groups; toggles flip", () => {
    const collapsed = toggleCollapsed(null)(DEFAULT_TASK_VIEW);
    expect(collapsed.collapsed).toEqual([""]);
    expect(groupBy("ColPriority")(collapsed).collapsed).toEqual([]);
    expect(toggleCollapsed(null)(collapsed).collapsed).toEqual([]);
    expect(
      toggleHidden("ColDue")(toggleHidden("ColDue")(DEFAULT_TASK_VIEW)).hidden
    ).toEqual([]);
    expect(toggleFrozen(DEFAULT_TASK_VIEW).frozen).toBe(0);
    expect(sortBy("ColDue", "desc")(DEFAULT_TASK_VIEW).sorts).toEqual([
      { fieldId: "ColDue", direction: "desc" },
    ]);
  });
});
