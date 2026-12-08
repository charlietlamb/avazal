import { describe, expect, test } from "bun:test";
import type { FieldType, TaskField } from "@avazal/schema/tasks/tasks";
import { TaskFieldId } from "@avazal/schema/tasks/tasks";
import { sheetLanes } from "@/tasks/views/sheet-lanes";

const field = (
  id: string,
  type: FieldType,
  role: TaskField["role"] = null
): TaskField => ({
  id: TaskFieldId.make(id),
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
  field("Message", { _tag: "Ref" }),
  field("Context", { _tag: "Text" }),
  field(
    "Priority",
    { _tag: "Choice", variant: "priority", multi: false, options: [] },
    "priority"
  ),
];

const AGENT = {
  ...field("Agent", { _tag: "Agent" }),
  origin: "avazal" as const,
};

const shape = (fields: readonly TaskField[]) =>
  sheetLanes(fields).lanes.map((lane) => [lane.field.id, lane.width]);

describe("sheetLanes", () => {
  test("keeps every lane at its width", () => {
    expect(shape(FIELDS)).toEqual([
      [TaskFieldId.make("Assignee"), 150],
      [TaskFieldId.make("Due date"), 104],
      [TaskFieldId.make("Message"), 150],
      [TaskFieldId.make("Context"), 172],
      [TaskFieldId.make("Priority"), 96],
    ]);
  });

  test("the standard lanes fit the 1138px table beside a 400px title", () => {
    expect(sheetLanes(FIELDS).minWidth).toBe(1112);
  });

  test("an Agent field added last stays a lane and widens the sheet past 1138px", () => {
    const fit = sheetLanes([...FIELDS, AGENT]);
    expect(fit.lanes.at(-1)).toEqual({ field: AGENT, width: 200 });
    expect(fit.minWidth).toBe(1312);
  });

  test("an Avazal field's lane makes room for its mark", () => {
    const estimate = {
      ...field("Estimate", { _tag: "Number" }),
      origin: "avazal" as const,
    };
    expect(sheetLanes([estimate]).lanes[0]?.width).toBe(112);
  });

  test("with no lanes the sheet needs only the title and actions", () => {
    expect(sheetLanes([])).toEqual({ lanes: [], minWidth: 440 });
  });
});
