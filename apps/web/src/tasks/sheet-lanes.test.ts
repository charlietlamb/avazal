import { describe, expect, test } from "bun:test";
import type { FieldType, TaskField } from "@avazal/schema/tasks";
import { fitLanes } from "@/tasks/sheet-lanes";

const field = (
  id: string,
  type: FieldType,
  role: TaskField["role"] = null
): TaskField => ({ id, name: id, type, role, editable: true, system: false });

const FIELDS = [
  field("Assignee", { _tag: "Person", multi: true }, "assignee"),
  field("Due date", { _tag: "Date" }, "due"),
  field(
    "Priority",
    { _tag: "Choice", variant: "priority", multi: false, options: [] },
    "priority"
  ),
  field("Message", { _tag: "Ref" }),
  field("Context", { _tag: "Text" }),
];

const shape = (available: number) => {
  const fit = fitLanes(FIELDS, available);
  return {
    lanes: fit.lanes.map((lane) => [lane.field.id, lane.width]),
    dropped: fit.dropped.map((entry) => entry.id),
  };
};

describe("fitLanes", () => {
  test("T1: the full sheet drops only Context", () => {
    expect(shape(1184)).toEqual({
      lanes: [
        ["Assignee", 156],
        ["Due date", 120],
        ["Priority", 96],
        ["Message", 188],
      ],
      dropped: ["Context"],
    });
  });

  test("T2: with the 380px pane open, Priority and Message drop too", () => {
    expect(shape(804)).toEqual({
      lanes: [
        ["Assignee", 156],
        ["Due date", 156],
      ],
      dropped: ["Priority", "Message", "Context"],
    });
  });

  test("a narrow sheet keeps only the title", () => {
    expect(shape(500).lanes).toEqual([]);
  });
});
