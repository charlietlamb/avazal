import { expect, test } from "bun:test";
import {
  TODO_SHEET_FIELDS,
  tasksOf,
} from "@/components/dev/todo-sheet/todo-sheet-fixture";
import { STATUS_PICKER_FIELD } from "@/components/dev/todo-sheet/todo-status-field";
import { canShowProgress, visibleProgress } from "@/tasks/task-progress";

test("only shows progress on open, unarchived checkbox-only Todos", () => {
  const [checked, open] = tasksOf([
    { id: 1, title: "Open" },
    { id: 2, title: "Checked", done: true },
  ]);
  if (!(open && checked)) {
    throw new Error("Expected two Todo fixtures");
  }
  const task = { ...open, progress: "blocked" } as const;
  expect(canShowProgress(open, TODO_SHEET_FIELDS)).toBe(true);
  expect(visibleProgress(open, TODO_SHEET_FIELDS)).toBeUndefined();
  expect(visibleProgress(task, TODO_SHEET_FIELDS)).toBe("blocked");
  expect(
    visibleProgress(
      { ...task, values: checked.values },
      TODO_SHEET_FIELDS,
      false
    )
  ).toBeUndefined();
  expect(
    visibleProgress({ ...task, archived: true }, TODO_SHEET_FIELDS)
  ).toBeUndefined();
  expect(
    visibleProgress(task, [...TODO_SHEET_FIELDS, STATUS_PICKER_FIELD])
  ).toBeUndefined();
});
