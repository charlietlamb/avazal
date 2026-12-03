import { expect, test } from "bun:test";
import {
  TODO_SHEET_FIELDS,
  tasksOf,
} from "@/components/dev/todo-sheet/todo-sheet-fixture";
import { STATUS_PICKER_FIELD } from "@/components/dev/todo-sheet/todo-status-field";
import { taskStatus } from "@/tasks/todo-status";

const [task] = tasksOf([{ id: 1, title: "Changelog", done: true }]);

test("uses the selected Todo status when a completion checkbox also exists", () => {
  const type = STATUS_PICKER_FIELD.type;
  if (type._tag !== "Choice" || task === undefined) {
    throw new Error("Expected the status picker fixture");
  }
  for (const { id, group, label } of type.options) {
    expect(
      taskStatus(
        {
          ...task,
          values: { ...task.values, Status: { _tag: "Choices", ids: [id] } },
        },
        [...TODO_SHEET_FIELDS, STATUS_PICKER_FIELD]
      )
    ).toEqual({ group: group ?? "todo", label });
  }
});

test("uses field order when more than one status is selected", () => {
  const type = STATUS_PICKER_FIELD.type;
  if (type._tag !== "Choice" || task === undefined) {
    throw new Error("Expected the status picker fixture");
  }
  const [first, second] = type.options;
  if (!(first && second)) {
    throw new Error("Expected two status options");
  }
  expect(
    taskStatus(
      {
        ...task,
        values: {
          ...task.values,
          Status: { _tag: "Choices", ids: [second.id, first.id] },
        },
      },
      [STATUS_PICKER_FIELD]
    )
  ).toEqual({ group: first.group ?? "todo", label: first.label });
});

test("uses checkbox completion if no explicit status is selected and leaves unknown status blank", () => {
  if (task === undefined) {
    throw new Error("Expected the Todo fixture");
  }
  expect(taskStatus(task, TODO_SHEET_FIELDS)).toEqual({
    group: "done",
    label: "Done",
  });
  expect(
    taskStatus(
      {
        ...task,
        values: { ...task.values, Done: { _tag: "Checkbox", checked: false } },
      },
      TODO_SHEET_FIELDS
    )
  ).toEqual({ group: "todo", label: "Open" });
  expect(taskStatus(task, [STATUS_PICKER_FIELD])).toBeNull();
  expect(taskStatus(task, TODO_SHEET_FIELDS, false)).toEqual({
    group: "todo",
    label: "Open",
  });
});
