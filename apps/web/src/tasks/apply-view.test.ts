import { describe, expect, test } from "bun:test";
import { ConversationId } from "@avazal/schema/chat-ids";
import {
  DEFAULT_TASK_VIEW,
  type TaskSource,
  type TaskView,
} from "@avazal/schema/tasks";
import { launchTracker } from "@avazal/testing/chat-board-surfaces";
import { applyView } from "@/tasks/apply-view";

const NAMES: Readonly<Record<string, string>> = {
  U0MAYA: "Maya Chen",
  U0DANIEL: "Daniel Ortiz",
  U0CHARLIE: "Charlie Lamb",
  U0SARAH: "Sarah Kim",
};

const source: TaskSource = {
  ref: {
    _tag: "SlackList",
    conversationId: ConversationId.make("chcv_design"),
    fileId: launchTracker.fileId,
  },
  title: launchTracker.title,
  fields: launchTracker.fields,
  tasks: launchTracker.tasks,
  members: [],
  link: null,
  capabilities: { create: true, comments: "link" },
};

const run = (view: Partial<TaskView>, search = "") =>
  applyView(
    source,
    { ...DEFAULT_TASK_VIEW, ...view },
    search,
    (id) => NAMES[id] ?? id
  );

const titles = (view: Partial<TaskView>, search = "") =>
  run(view, search).groups.flatMap((group) =>
    group.tasks.map((task): string => task.id)
  );

describe("applyView", () => {
  test("keeps source order with no filters, sorts or groups", () => {
    const applied = run({});
    expect(applied.groups).toHaveLength(1);
    expect(applied.shown).toBe(6);
    expect(applied.total).toBe(6);
  });

  test("filters by choice, checkbox and emptiness", () => {
    expect(
      titles({
        filters: [
          { fieldId: "ColDone", op: { _tag: "Is", values: ["false"] } },
        ],
      })
    ).toEqual(["Rec0CREDIT", "Rec0INVOICE", "Rec0FAQ", "Rec0FIRSTRUN"]);
    expect(
      titles({ filters: [{ fieldId: "ColMessage", op: { _tag: "Empty" } }] })
    ).toEqual(["Rec0RATECARD", "Rec0FAQ", "Rec0PRORATION"]);
    expect(
      titles({
        filters: [
          { fieldId: "ColDue", op: { _tag: "Before", date: "2026-10-21" } },
        ],
      })
    ).toEqual(["Rec0RATECARD", "Rec0PRORATION"]);
  });

  test("searches people by name, not id", () => {
    expect(titles({}, "maya")).toEqual(["Rec0CREDIT", "Rec0FIRSTRUN"]);
  });

  test("sorts by priority rank then due date, descending flips", () => {
    expect(
      titles({
        sorts: [
          { fieldId: "ColPriority", direction: "asc" },
          { fieldId: "ColDue", direction: "asc" },
        ],
      })
    ).toEqual([
      "Rec0INVOICE",
      "Rec0CREDIT",
      "Rec0RATECARD",
      "Rec0PRORATION",
      "Rec0FIRSTRUN",
      "Rec0FAQ",
    ]);
    expect(
      titles({ sorts: [{ fieldId: "ColDue", direction: "desc" }] })[0]
    ).toBe("Rec0FAQ");
  });

  test("groups by priority in option order and marks collapsed groups", () => {
    const applied = run({ groupBy: "ColPriority", collapsed: ["1"] });
    expect(
      applied.groups.map((group) => [
        group.label,
        group.tasks.length,
        group.collapsed,
      ])
    ).toEqual([
      ["High", 2, false],
      ["Medium", 2, false],
      ["Low", 2, true],
    ]);
  });

  test("hides fields but never the title; done lives in the title cell", () => {
    expect(
      run({ hidden: ["ColItem", "ColStatus"] }).fields.map((field) => field.id)
    ).toEqual([
      "ColItem",
      "ColAssignee",
      "ColDue",
      "ColPriority",
      "ColMessage",
    ]);
  });
});
