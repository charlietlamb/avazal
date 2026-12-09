import { describe, expect, test } from "bun:test";
import { ExternalId } from "@avazal/schema/chat/ids";
import {
  ChoiceOptionId,
  DEFAULT_TASK_VIEW,
  type FieldType,
  type Task,
  type TaskField,
  TaskFieldId,
} from "@avazal/schema/tasks/tasks";
import { boardFieldOf, boardLanes, boardView } from "@/tasks/views/board-lanes";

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

const option = (id: string) => ({
  id: ChoiceOptionId.make(id),
  label: id,
  color: null,
  group: null,
});

const choice = (
  id: string,
  variant: "select" | "status" | "priority",
  multi = false
) =>
  field(id, {
    _tag: "Choice",
    variant,
    multi,
    options: [option("todo"), option("doing"), option("done")],
  });

const STATUS = field("Status", choice("Status", "status").type, "status");
const PRIORITY = choice("Priority", "priority");
const TAGS = choice("Tags", "select", true);
const STAGE = choice("Stage", "select");
const DONE = field("Done", { _tag: "Checkbox" }, "done");
const OWNER = field("Owner", { _tag: "Person", multi: false });
const DUE = field("Due", { _tag: "Date" }, "due");

const task = (id: string): Task => ({
  id: ExternalId.make(id),
  values: {},
  createdAt: null,
  createdBy: null,
  updatedAt: null,
  comments: null,
  position: null,
  viewPositions: {},
});

describe("boardFieldOf", () => {
  test("lanes by the view's grouping when a board can hold it", () => {
    expect(boardFieldOf([STATUS, OWNER], "Owner")).toBe(OWNER);
  });

  test("falls back to status, then a single select, then done", () => {
    expect(boardFieldOf([DUE, STAGE, STATUS], "Due")).toBe(STATUS);
    expect(boardFieldOf([PRIORITY, TAGS, STAGE, DONE], null)).toBe(STAGE);
    expect(boardFieldOf([PRIORITY, TAGS, DONE], null)).toBe(DONE);
    expect(boardFieldOf([DUE], null)).toBeUndefined();
  });
});

describe("boardView", () => {
  test("groups the view by the board field and opens every lane", () => {
    const view = { ...DEFAULT_TASK_VIEW, groupBy: "Due", collapsed: ["x"] };
    expect(boardView(view, STATUS)).toEqual({
      ...view,
      groupBy: "Status",
      collapsed: [],
    });
    expect(boardView(view, undefined)).toBe(view);
  });
});

describe("boardLanes", () => {
  test("gives every option a lane in option order, empty ones included", () => {
    const groups = [
      { key: "done", label: "done", tasks: [task("A")] },
      { key: null, label: "No status", tasks: [task("B")] },
    ];
    expect(
      boardLanes(groups, STATUS).map((lane) => [lane.key, lane.tasks.length])
    ).toEqual([
      ["todo", 0],
      ["doing", 0],
      ["done", 1],
      [null, 1],
    ]);
  });

  test("keeps grouped people as they are", () => {
    const groups = [{ key: "U1", label: "Ana", tasks: [task("A")] }];
    expect(boardLanes(groups, OWNER)).toBe(groups);
  });
});
