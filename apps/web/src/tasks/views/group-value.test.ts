import { describe, expect, test } from "bun:test";
import type { TaskField } from "@avazal/schema/tasks/tasks";
import { ChoiceOptionId, TaskFieldId } from "@avazal/schema/tasks/tasks";
import { groupValues } from "@/tasks/views/group-value";

const field = (type: TaskField["type"], editable = true): TaskField => ({
  id: TaskFieldId.make("F"),
  name: "F",
  type,
  role: null,
  editable,
  system: false,
  origin: "source",
  sync: null,
});

const PRIORITY = field({
  _tag: "Choice",
  multi: false,
  options: [
    {
      id: ChoiceOptionId.make("high"),
      label: "High",
      color: null,
      group: null,
    },
  ],
  variant: "priority",
});

describe("groupValues", () => {
  test("a choice group prefills its option", () => {
    expect(groupValues(PRIORITY, "high")).toEqual({
      F: { _tag: "Choices", ids: ["high"] },
    });
  });

  test("empty groups, read-only fields and unknown kinds prefill nothing", () => {
    expect(groupValues(PRIORITY, null)).toBeNull();
    expect(
      groupValues(field({ _tag: "Date" }, false), "2026-11-03")
    ).toBeNull();
    expect(groupValues(field({ _tag: "Text" }), "x")).toBeNull();
    expect(groupValues(undefined, "high")).toBeNull();
  });
});
