import { describe, expect, test } from "bun:test";
import { launchTracker } from "@avazal/chat-fixtures/chat-board-surfaces";
import { ConversationId } from "@avazal/schema/chat-ids";
import {
  DEFAULT_TASK_VIEW,
  type TaskSource,
  type TaskView,
} from "@avazal/schema/tasks";
import { applyView } from "@/tasks/apply-view";
import { COMPLETED_OPEN } from "@/tasks/completed-section";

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
  run(view, search).ordered.map((task): string => task.id);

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
    ).toEqual(["Rec0FAQ", "Rec0RATECARD", "Rec0PRORATION"]);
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
      "Rec0FIRSTRUN",
      "Rec0FAQ",
      "Rec0RATECARD",
      "Rec0PRORATION",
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
      ["Low", 2, true],
    ]);
    expect(applied.completed?.tasks.map((task): string => task.id)).toEqual([
      "Rec0RATECARD",
      "Rec0PRORATION",
    ]);
  });

  test("Completed is collapsed by default, opens from the view and is forced open when nothing is open", () => {
    expect(run({}).completed).toEqual(
      expect.objectContaining({ open: false, forced: false })
    );
    expect(run({ collapsed: [COMPLETED_OPEN] }).completed?.open).toBe(true);
    const onlyDone = run({
      filters: [{ fieldId: "ColDone", op: { _tag: "Is", values: ["true"] } }],
    });
    expect(onlyDone.completed).toEqual(
      expect.objectContaining({ open: true, forced: true })
    );
    expect(onlyDone.groups.flatMap((group) => group.tasks)).toEqual([]);
  });

  test("counts open and done from the done field", () => {
    expect([run({}).open, run({}).done]).toEqual([4, 2]);
  });

  test("a held item keeps its section while its done value changes", () => {
    const [first] = source.tasks;
    if (first === undefined) {
      throw new Error("fixture has no tasks");
    }
    const checked: TaskSource = {
      ...source,
      tasks: source.tasks.map((task) =>
        task.id === first.id
          ? {
              ...task,
              values: {
                ...task.values,
                ColDone: { _tag: "Checkbox", checked: true },
              },
            }
          : task
      ),
    };
    const holds = new Map([
      [first.id, { section: "open" as const, updatedAt: 0 }],
    ]);
    const held = applyView(checked, DEFAULT_TASK_VIEW, "", (id) => id, holds);
    expect(held.groups[0]?.tasks[0]?.id).toBe(first.id);
    expect([held.open, held.done]).toEqual([3, 3]);
    const released = applyView(checked, DEFAULT_TASK_VIEW, "", (id) => id);
    expect(released.groups[0]?.tasks.map((task) => task.id)).not.toContain(
      first.id
    );
  });

  test("empty values sort last in either direction", () => {
    const desc = titles({
      sorts: [{ fieldId: "ColMessage", direction: "desc" }],
    });
    const asc = titles({
      sorts: [{ fieldId: "ColMessage", direction: "asc" }],
    });
    expect(desc.indexOf("Rec0FAQ")).toBe(3);
    expect(asc.indexOf("Rec0FAQ")).toBe(3);
  });

  test("person groups follow first appearance", () => {
    expect(
      run({ groupBy: "ColAssignee" }).groups.map((group) => group.label)
    ).toEqual([
      ...new Set(
        source.tasks
          .filter((task) => {
            const done = task.values.ColDone;
            return !(done?._tag === "Checkbox" && done.checked);
          })
          .map((task) => {
            const people = task.values.ColAssignee;
            return people?._tag === "People"
              ? (NAMES[people.ids[0] ?? ""] ?? "")
              : "";
          })
      ),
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
