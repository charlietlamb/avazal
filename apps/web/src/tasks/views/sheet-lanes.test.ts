import { describe, expect, test } from "bun:test";
import type { FieldType, TaskField } from "@avazal/schema/tasks/tasks";
import { fitLanes } from "@/tasks/views/sheet-lanes";

const field = (
  id: string,
  type: FieldType,
  role: TaskField["role"] = null
): TaskField => ({
  id,
  name: id,
  type,
  role,
  editable: true,
  system: false,
  origin: "source",
  sync: null,
});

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
  test("01: the 1128px table keeps every lane", () => {
    expect(shape(1128)).toEqual({
      lanes: [
        ["Assignee", 150],
        ["Due date", 104],
        ["Priority", 96],
        ["Message", 150],
        ["Context", 172],
      ],
      dropped: [],
    });
  });

  test("05: beside the pane Priority, Message and Context drop", () => {
    expect(shape(756)).toEqual({
      lanes: [
        ["Assignee", 150],
        ["Due date", 104],
      ],
      dropped: ["Priority", "Message", "Context"],
    });
  });

  test("13: the narrow window keeps Assignee and Due date", () => {
    expect(shape(712).dropped).toEqual(["Priority", "Message", "Context"]);
  });

  test("an Avazal field's lane makes room for its mark", () => {
    const estimate = {
      ...field("Estimate", { _tag: "Number" }),
      origin: "avazal" as const,
    };
    expect(fitLanes([estimate], 1128).lanes[0]?.width).toBe(112);
  });

  test("too narrow for any lane keeps only the title", () => {
    expect(shape(420)).toEqual({
      lanes: [],
      dropped: ["Assignee", "Due date", "Priority", "Message", "Context"],
    });
  });
});
