import { describe, expect, test } from "bun:test";
import { DEFAULT_TASK_VIEW, type TaskField } from "@avazal/schema/tasks/tasks";
import {
  isComplete,
  operatorsFor,
  toggleValue,
  withOperator,
} from "@/tasks/filters/filter-parts";
import { slackShapeOf } from "@/tasks/views/list-views";
import { addFilter, replaceFilter } from "@/tasks/views/view-edits";

const fieldOf = (type: TaskField["type"]) => ({ type }) as TaskField;

describe("filter parts", () => {
  test("operators are the ones Slack can save, per field kind", () => {
    expect(operatorsFor(fieldOf({ _tag: "Checkbox" }))).toEqual([
      "Is",
      "IsNot",
    ]);
    expect(operatorsFor(fieldOf({ _tag: "Date" }))).toEqual([
      "Before",
      "After",
      "Empty",
      "NotEmpty",
    ]);
    expect(operatorsFor(fieldOf({ _tag: "Text" }))).toEqual([
      "Contains",
      "Empty",
      "NotEmpty",
    ]);
  });

  test("switching operator keeps values and dates where they still apply", () => {
    const is = { _tag: "Is", values: ["high"] } as const;
    expect(withOperator(is, "IsNot", "2026-11-22")).toEqual({
      _tag: "IsNot",
      values: ["high"],
    });
    expect(withOperator(is, "Before", "2026-11-22")).toEqual({
      _tag: "Before",
      date: "2026-11-22",
    });
    expect(withOperator(is, "Contains", "2026-11-22")).toEqual({
      _tag: "Contains",
      text: "",
    });
  });

  test("values toggle in and out, keeping is not", () => {
    const op = toggleValue({ _tag: "IsNot", values: ["a"] }, "b");
    expect(op).toEqual({ _tag: "IsNot", values: ["a", "b"] });
    expect(toggleValue(op, "a")).toEqual({ _tag: "IsNot", values: ["b"] });
    expect(toggleValue({ _tag: "Empty" }, "a")).toEqual({
      _tag: "Is",
      values: ["a"],
    });
  });

  test("a chip still being filled in is not saved to Slack", () => {
    const view = [
      addFilter({ fieldId: "Pri", op: { _tag: "Is", values: [] } }),
      addFilter({ fieldId: "Ctx", op: { _tag: "Contains", text: " " } }),
      addFilter({ fieldId: "Due", op: { _tag: "Empty" } }),
    ].reduce((current, edit) => edit(current), DEFAULT_TASK_VIEW);
    expect(view.filters.filter(isComplete)).toHaveLength(1);
    expect(slackShapeOf(view).filters).toEqual([
      { fieldId: "Due", op: { _tag: "Empty" } },
    ]);
  });

  test("changing a chip's field replaces it in place and drops a duplicate", () => {
    const view = [
      addFilter({ fieldId: "Pri", op: { _tag: "Empty" } }),
      addFilter({ fieldId: "Due", op: { _tag: "Empty" } }),
      replaceFilter("Pri", { fieldId: "Due", op: { _tag: "NotEmpty" } }),
    ].reduce((current, edit) => edit(current), DEFAULT_TASK_VIEW);
    expect(view.filters).toEqual([
      { fieldId: "Due", op: { _tag: "NotEmpty" } },
    ]);
  });
});
