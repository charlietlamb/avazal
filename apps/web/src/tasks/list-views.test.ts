import { describe, expect, test } from "bun:test";
import { ConversationId, ExternalId } from "@avazal/schema/chat-ids";
import {
  DEFAULT_TASK_VIEW,
  type ListView,
  type TaskField,
  type TaskSource,
} from "@avazal/schema/tasks";
import {
  defaultTabOf,
  effectiveView,
  markEdited,
  viewTabsOf,
} from "@/tasks/list-views";

const field = (id: string, role: TaskField["role"]): TaskField => ({
  id,
  name: id,
  type: role === "done" ? { _tag: "Checkbox" } : { _tag: "Text" },
  role,
  editable: true,
  system: false,
});

const view = (patch: Partial<ListView>): ListView => ({
  id: "View0",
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
      view({ id: "ViewMine", name: "Assigned to me" }),
      view({ id: "ViewAll", name: "All items", preset: "all" }),
      view({ id: "ViewOpen", name: "Incomplete items", preset: "open" }),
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
        view({ id: "ViewAll", name: "All items", preset: "all" }),
        view({ id: "ViewBoard", name: "By status", kind: "board" }),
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
        id: "ViewOpen",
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
