import { describe, expect, test } from "bun:test";
import { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import {
  DEFAULT_TASK_VIEW,
  type ListView,
  ListViewId,
  type TaskField,
  TaskFieldId,
  type TaskSource,
  VIEWER,
} from "@avazal/schema/tasks/tasks";
import {
  defaultTabOf,
  differsFromSlack,
  effectiveView,
  markEdited,
  viewTabsOf,
  withSavedShape,
} from "@/tasks/views/list-views";

const field = (id: string, role: TaskField["role"]): TaskField => ({
  id: TaskFieldId.make(id),
  name: id,
  type: role === "done" ? { _tag: "Checkbox" } : { _tag: "Text" },
  role,
  editable: true,
  system: false,
  origin: "source",
  sync: null,
});

const view = (patch: Partial<ListView>): ListView => ({
  id: ListViewId.make("View0"),
  name: "View",
  kind: "table",
  preset: null,
  columns: [],
  filters: [],
  sorts: [],
  groupBy: null,
  showCompleted: true,
  ...patch,
});

const sourceOf = (
  fields: readonly TaskField[],
  views: readonly ListView[],
  defaultView: string | null = null
): TaskSource => ({
  ref: {
    _tag: "SlackList",
    conversationId: ConversationId.make("chcv_team"),
    fileId: ExternalId.make("F0LIST"),
  },
  title: "Todo",
  fields,
  tasks: [],
  members: [],
  link: null,
  capabilities: { create: true, comments: "native" },
  views,
  defaultView,
});

const TODO = [field("Name", "title"), field("Done", "done")];
const BUGS = [field("Name", "title")];

describe("viewTabsOf", () => {
  test("a list with a done field and no views gets Open, Completed, All items", () => {
    const tabs = viewTabsOf(sourceOf(TODO, []));
    expect(tabs.map((tab) => tab.label)).toEqual([
      "Open",
      "Completed",
      "All items",
    ]);
    expect(defaultTabOf(sourceOf(TODO, []), tabs)?.label).toBe("Open");
  });

  test("Slack views keep Open, Completed, All items first, then custom views", () => {
    const source = sourceOf(TODO, [
      view({ id: ListViewId.make("ViewMine"), name: "Assigned to me" }),
      view({
        id: ListViewId.make("ViewAll"),
        name: "All items",
        preset: "all",
      }),
      view({
        id: ListViewId.make("ViewOpen"),
        name: "Incomplete items",
        preset: "open",
      }),
    ]);
    expect(viewTabsOf(source).map((tab) => tab.label)).toEqual([
      "Open",
      "Completed",
      "All items",
      "Assigned to me",
    ]);
  });

  test("a list without a done field opens on Slack's default view", () => {
    const source = sourceOf(
      BUGS,
      [
        view({
          id: ListViewId.make("ViewAll"),
          name: "All items",
          preset: "all",
        }),
        view({
          id: ListViewId.make("ViewBoard"),
          name: "By status",
          kind: "board",
        }),
      ],
      "ViewBoard"
    );
    const tabs = viewTabsOf(source);
    expect(tabs.map((tab) => tab.label)).toEqual(["All items", "By status"]);
    expect(defaultTabOf(source, tabs)?.id).toBe("ViewBoard");
  });
});

describe("effectiveView", () => {
  const [tab] = viewTabsOf(
    sourceOf(TODO, [
      view({
        id: ListViewId.make("ViewOpen"),
        preset: "open",
        sorts: [{ fieldId: "Name", direction: "asc" }],
        columns: [{ fieldId: "Done", visible: false }],
      }),
    ])
  );

  test("an untouched view follows Slack's sort and hidden fields", () => {
    if (tab === undefined) {
      throw new Error("no tab");
    }
    const applied = effectiveView(tab, DEFAULT_TASK_VIEW);
    expect(applied.sorts).toEqual([{ fieldId: "Name", direction: "asc" }]);
    expect(applied.hidden).toEqual(["Done"]);
  });

  test("an edited view wins, with or without the edited flag", () => {
    if (tab === undefined) {
      throw new Error("no tab");
    }
    expect(effectiveView(tab, markEdited(DEFAULT_TASK_VIEW)).sorts).toEqual([]);
    const fromOldApi = { ...DEFAULT_TASK_VIEW, groupBy: "Name" };
    expect(effectiveView(tab, fromOldApi).groupBy).toBe("Name");
  });
});

describe("views against Slack", () => {
  const mine = view({
    id: ListViewId.make("ViewMine"),
    filters: [{ fieldId: "Name", op: { _tag: "Is", values: [VIEWER] } }],
    columns: [
      { fieldId: "Name", visible: true },
      { fieldId: "Done", visible: true },
    ],
  });
  const source = sourceOf(TODO, [mine]);
  const tab = viewTabsOf(source).find((entry) => entry.id === "ViewMine");

  test("an untouched view carries Slack's filters and matches Slack", () => {
    if (tab === undefined) {
      throw new Error("no tab");
    }
    const base = effectiveView(tab, undefined);
    expect(base.filters).toEqual(mine.filters);
    expect(differsFromSlack(tab, base)).toBe(false);
    expect(differsFromSlack(tab, { ...base, widths: { Name: 300 } })).toBe(
      false
    );
    expect(differsFromSlack(tab, { ...base, filters: [] })).toBe(true);
    expect(differsFromSlack(tab, { ...base, hidden: ["Done"] })).toBe(true);
  });

  test("a saved shape lands on the Slack view so the tab follows it", () => {
    const saved = withSavedShape(source, "ViewMine", {
      filters: [],
      sorts: [{ fieldId: "Name", direction: "desc" }],
      groupBy: null,
      hidden: ["Done"],
    });
    const [after] = saved.views;
    expect(after?.filters).toEqual([]);
    expect(after?.sorts).toEqual([{ fieldId: "Name", direction: "desc" }]);
    expect(after?.columns).toEqual([
      { fieldId: "Name", visible: true },
      { fieldId: "Done", visible: false },
    ]);
  });
});
