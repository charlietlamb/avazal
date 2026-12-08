import { describe, expect, test } from "bun:test";
import { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import {
  DEFAULT_TASK_VIEW,
  type ListView,
  ListViewId,
  type Task,
  type TaskField,
  TaskFieldId,
  type TaskSource,
  type TaskView,
  VIEWER,
} from "@avazal/schema/tasks/tasks";
import { WorkItemId } from "@avazal/schema/tasks/work";
import type { DoneHolds } from "@/tasks/done-holds";
import { type ApplyInput, applyView } from "@/tasks/views/apply-view";
import { DUE_WINDOWS } from "@/tasks/views/due-windows";
import {
  effectiveView,
  slackShapeOf,
  viewTabsOf,
} from "@/tasks/views/list-views";

const field = (
  id: string,
  type: TaskField["type"],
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

const FIELDS: readonly TaskField[] = [
  field("Name", { _tag: "Text" }, "title"),
  field("Done", { _tag: "Checkbox" }, "done"),
  field("Owner", { _tag: "Person", multi: false }, "assignee"),
  field("Due", { _tag: "Date" }, "due"),
];

interface Row {
  readonly done?: boolean;
  readonly due?: string;
  readonly id: string;
  readonly owner?: string;
  readonly position: number | null;
  readonly updated?: number;
  readonly views?: Readonly<Record<string, number>>;
}

const taskOf = (row: Row): Task => ({
  id: ExternalId.make(row.id),
  values: {
    Name: {
      _tag: "Text",
      rich: {
        blocks: [
          { _tag: "Section", inlines: [{ _tag: "Text", text: row.id }] },
        ],
      },
    },
    Done: { _tag: "Checkbox", checked: row.done === true },
    ...(row.owner === undefined
      ? {}
      : { Owner: { _tag: "People", ids: [ExternalId.make(row.owner)] } }),
    ...(row.due === undefined ? {} : { Due: { _tag: "Date", date: row.due } }),
  },
  createdAt: null,
  createdBy: null,
  updatedAt: new Date(row.updated ?? 0),
  comments: null,
  position: row.position,
  viewPositions: row.views ?? {},
});

const ROWS: readonly Row[] = [
  {
    id: "r472",
    position: 472,
    owner: "U0ME",
    due: "2026-11-09",
    views: { View0MINE: 3 },
  },
  { id: "r475", position: 475, done: true, updated: 2 },
  { id: "r471", position: 471, owner: "U0ME", views: { View0MINE: 9 } },
  { id: "r470", position: 470, due: "2026-11-03" },
  { id: "r474", position: 474, done: true, updated: 5, owner: "U0ME" },
  { id: "r473", position: 473, owner: "U0YOU" },
];

const custom = (patch: Partial<ListView>): ListView => ({
  id: ListViewId.make("View0MINE"),
  name: "Assigned to me",
  kind: "table",
  preset: null,
  columns: [],
  filters: [{ fieldId: "Owner", op: { _tag: "Is", values: [VIEWER] } }],
  sorts: [],
  groupBy: null,
  showCompleted: false,
  ...patch,
});

const sourceOf = (views: readonly ListView[] = []): TaskSource => ({
  ref: {
    _tag: "SlackList",
    conversationId: ConversationId.make("chcv_team"),
    fileId: ExternalId.make("F0LIST"),
  },
  title: "Todo",
  fields: FIELDS,
  tasks: ROWS.map(taskOf),
  members: [],
  link: null,
  capabilities: { create: true, comments: "native" },
  views,
  defaultView: null,
});

const run = (
  tabId: string,
  patch: Partial<Omit<ApplyInput, "tab" | "tabs">> = {}
) => {
  const source = patch.source ?? sourceOf();
  const tabs = viewTabsOf(source);
  const tab = tabs.find((entry) => entry.id === tabId);
  if (tab === undefined) {
    throw new Error(`no tab ${tabId}`);
  }
  return applyView({
    holds: new Map(),
    me: "U0ME",
    nameOf: (id) => id,
    search: "",
    source,
    tab,
    tabs,
    today: "2026-11-04",
    view: effectiveView(tab, undefined),
    ...patch,
  });
};

const ids = (applied: ReturnType<typeof run>) =>
  applied.ordered.map((task): string => task.id);

const sorted = (view: Partial<TaskView>) => ({
  view: { ...DEFAULT_TASK_VIEW, ...view },
});

describe("applyView", () => {
  test("Open follows Slack position, not API order", () => {
    expect(ids(run("@open"))).toEqual(["r470", "r471", "r472", "r473"]);
  });

  test("All items keeps done rows in place", () => {
    expect(ids(run("@all"))).toEqual([
      "r470",
      "r471",
      "r472",
      "r473",
      "r474",
      "r475",
    ]);
  });

  test("Completed is newest first", () => {
    expect(ids(run("@completed"))).toEqual(["r474", "r475"]);
  });

  test("archived items leave every tab for their own Archived tab", () => {
    const plain = sourceOf();
    expect(viewTabsOf(plain).map((tab) => tab.id)).not.toContain("@archived");
    const source = {
      ...plain,
      tasks: plain.tasks.map((task) =>
        task.id === "r471" || task.id === "r475"
          ? {
              ...task,
              work: {
                id: WorkItemId.make(
                  `00000000-0000-4000-a000-${"1".padStart(12, "0")}`
                ),
                key: "WORK-1",
                mergeRule: { enabled: false, revision: 0 },
                archived: true,
              },
            }
          : task
      ),
    };
    expect(ids(run("@open", { source }))).toEqual(["r470", "r472", "r473"]);
    expect(ids(run("@completed", { source }))).toEqual(["r474"]);
    expect(ids(run("@archived", { source }))).toEqual(["r471", "r475"]);
    expect(run("@open", { source }).counts.get("@all")).toBe(4);
  });

  test("a custom view uses its own positions and the viewer filter", () => {
    const source = sourceOf([custom({})]);
    expect(ids(run("View0MINE", { source }))).toEqual(["r472", "r471"]);
  });

  test("counts every tab with search and filters applied", () => {
    const source = sourceOf([custom({})]);
    expect([...run("@open", { source }).counts]).toEqual([
      ["@open", 4],
      ["@completed", 2],
      ["@all", 6],
      ["View0MINE", 2],
    ]);
    expect(run("@open", { source, search: "r47" }).counts.get("@all")).toBe(6);
    expect(run("@open", { source, search: "r475" }).counts.get("@open")).toBe(
      0
    );
  });

  test("a Slack view's filters are chips: other tabs count without them, removing one widens the view", () => {
    const source = sourceOf([custom({})]);
    const mine = run("View0MINE", { source });
    expect(mine.counts.get("@open")).toBe(4);
    expect(mine.counts.get("View0MINE")).toBe(2);
    const widened = run("View0MINE", { source, view: DEFAULT_TASK_VIEW });
    expect(ids(widened)).toHaveLength(4);
    expect(widened.counts.get("View0MINE")).toBe(4);
  });

  test("a filter added on top of a Slack view also narrows the other tabs", () => {
    const source = sourceOf([custom({})]);
    const tab = viewTabsOf(source).find((entry) => entry.id === "View0MINE");
    if (tab === undefined) {
      throw new Error("no tab");
    }
    const base = effectiveView(tab, undefined);
    const applied = run("View0MINE", {
      source,
      search: "",
      view: {
        ...base,
        filters: [...base.filters, { fieldId: "Due", op: { _tag: "Empty" } }],
      },
    });
    expect(applied.counts.get("@all")).toBeLessThan(6);
  });

  test("an active sort replaces position order; clearing it returns", () => {
    const view = sorted({ sorts: [{ fieldId: "Due", direction: "asc" }] });
    expect(ids(run("@open", view))).toEqual(["r470", "r472", "r471", "r473"]);
    expect(ids(run("@open", sorted({})))).toEqual([
      "r470",
      "r471",
      "r472",
      "r473",
    ]);
  });

  test("a held row stays in Open while counts move at once", () => {
    const holds: DoneHolds = new Map([
      [ExternalId.make("r474"), { section: "open", updatedAt: 5 }],
    ]);
    const applied = run("@open", { holds });
    expect(ids(applied)).toContain("r474");
    expect(applied.counts.get("@open")).toBe(4);
  });

  test("Nothing open when every row is done", () => {
    const source = {
      ...sourceOf(),
      tasks: ROWS.map((row) => taskOf({ ...row, done: true })),
    };
    expect(run("@open", { source }).nothingOpen).toBe(true);
    expect(run("@open").nothingOpen).toBe(false);
  });

  test("columns follow the Slack view's order and hide what it hides", () => {
    const source = sourceOf([
      custom({
        columns: [
          { fieldId: "Name", visible: true },
          { fieldId: "Due", visible: true },
          { fieldId: "Owner", visible: true },
        ],
      }),
    ]);
    const applied = run("View0MINE", {
      source,
      ...sorted({ hidden: ["Owner"] }),
    });
    expect(applied.fields.map((entry) => entry.id)).toEqual([
      TaskFieldId.make("Name"),
      TaskFieldId.make("Due"),
    ]);
    expect(applied.hiddenFields.map((entry) => entry.id)).toEqual([
      TaskFieldId.make("Owner"),
    ]);
  });

  test("rows without a position keep API order after positioned ones", () => {
    const source = {
      ...sourceOf(),
      tasks: [
        taskOf({ id: "b", position: null }),
        taskOf({ id: "a", position: null }),
        taskOf({ id: "c", position: 1 }),
      ],
    };
    expect(ids(run("@all", { source }))).toEqual(["c", "b", "a"]);
  });

  test("person groups keep name order whichever row sorts first, so archiving a row never moves its group", () => {
    const keys = (direction: "asc" | "desc") =>
      run(
        "@open",
        sorted({
          groupBy: "Owner",
          sorts: [{ fieldId: "Owner", direction }],
        })
      ).groups.map((group) => group.key);
    expect(keys("desc")).toEqual(["U0ME", "U0YOU", null]);
    expect(keys("asc")).toEqual(["U0ME", "U0YOU", null]);
  });

  test("due windows group by today's date and stay out of the Slack view", () => {
    const view = sorted({ groupBy: DUE_WINDOWS });
    const applied = run("@open", { ...view, today: "2026-11-03" });
    expect(
      applied.groups.map((group) => [
        group.label,
        group.tasks.map((task): string => task.id),
      ])
    ).toEqual([
      ["This week", ["r470"]],
      ["Later", ["r471", "r472", "r473"]],
    ]);
    expect(applied.grouped).toBe(true);
    expect(run("@open", view).groups.map((group) => group.key)).toEqual([
      "overdue",
      "later",
    ]);
    expect(slackShapeOf(view.view).groupBy).toBeNull();
  });
});

describe("Slack view writes", () => {
  test("Avazal fields never reach Slack's hidden columns", () => {
    const hidden = [
      "Priority",
      "avz:6f1c2a4e-1b7d-4c55-9a51-0d1f9e3a0b11",
      "Context",
    ];
    expect(slackShapeOf({ ...DEFAULT_TASK_VIEW, hidden }).hidden).toEqual([
      "Context",
      "Priority",
    ]);
  });
});
