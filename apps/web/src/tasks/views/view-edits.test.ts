import { describe, expect, test } from "bun:test";
import { DEFAULT_TASK_VIEW } from "@avazal/schema/tasks/tasks";
import {
  clearFilters,
  groupBy,
  sortBy,
  toggleCollapsed,
  toggleFrozen,
  toggleHidden,
} from "@/tasks/views/view-edits";

describe("view edits", () => {
  test("clearing filters keeps the rest of the view", () => {
    const view = {
      ...DEFAULT_TASK_VIEW,
      filters: [{ fieldId: "ColDue", op: { _tag: "Empty" } } as const],
    };
    expect(clearFilters(view)).toEqual(DEFAULT_TASK_VIEW);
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
