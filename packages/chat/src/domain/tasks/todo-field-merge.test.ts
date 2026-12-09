import { describe, expect, test } from "bun:test";
import { SlackFileId, SlackListItemId } from "@avazal/schema/chat/ids";
import type { TaskField, TaskSource } from "@avazal/schema/tasks/tasks";
import { ListViewId, TaskFieldId } from "@avazal/schema/tasks/tasks";
import { WorkItemId } from "@avazal/schema/tasks/work";
import type { TodoField } from "./todo-field";
import { mergeTodoFields } from "./todo-field-merge";

const ESTIMATE = "00000000-0000-4000-8000-000000000001";
const OWNER = "00000000-0000-4000-8000-000000000002";
const USER = { userId: "user", listOwner: false };
const WORK = WorkItemId.make("00000000-0000-4000-8000-0000000000aa");

const slackField = (id: string): TaskField => ({
  id: TaskFieldId.make(id),
  name: id,
  type: { _tag: "Text" },
  role: null,
  editable: true,
  system: false,
  origin: "source",
  sync: null,
});

const todoField = (id: string, patch: Partial<TodoField> = {}): TodoField => ({
  id,
  name: id,
  type: { _tag: "Number" },
  createdByUserId: "user",
  afterFieldId: "Col0",
  defaultVisible: true,
  views: {},
  slackColumnId: null,
  sync: null,
  ...patch,
});

const view = (id: string, fieldIds: readonly string[]) => ({
  id: ListViewId.make(id),
  name: id,
  kind: "table" as const,
  preset: null,
  columns: fieldIds.map((fieldId) => ({ fieldId, visible: true })),
  filters: [],
  sorts: [],
  groupBy: null,
  showCompleted: true,
});

const source: TaskSource = {
  ref: {
    _tag: "SlackList",
    conversationId: "chcv_1" as TaskSource["ref"]["conversationId"],
    fileId: SlackFileId.make("F1"),
  },
  title: "Todos",
  fields: [slackField("Col0"), slackField("Col1")],
  tasks: [
    {
      id: SlackListItemId.make("Rec1"),
      work: {
        id: WORK,
        key: "WORK-1",
        mergeRule: { enabled: false, revision: 0 },
        archived: false,
      },
      values: { Col0: { _tag: "Text", rich: { blocks: [] } } },
      createdAt: null,
      createdBy: null,
      updatedAt: null,
      comments: null,
      position: null,
      viewPositions: {},
    },
  ],
  members: [],
  link: null,
  capabilities: { create: true, comments: "native" },
  views: [view("All", ["Col1", "Col0"]), view("Mine", ["Col0"])],
  defaultView: null,
};

describe("mergeTodoFields", () => {
  test("a list without Avazal fields keeps its fields, views and tasks", () => {
    const merged = mergeTodoFields(source, [], new Map(), USER);
    expect(merged.fields.map((field) => field.id)).toEqual([
      TaskFieldId.make("Col0"),
      TaskFieldId.make("Col1"),
    ]);
    expect(merged.views).toEqual(source.views);
    expect(merged.tasks).toEqual(source.tasks);
  });

  test("a Slack text column is manageable by the list owner only", () => {
    const owner = mergeTodoFields(source, [], new Map(), {
      userId: "someone",
      listOwner: true,
    });
    const member = mergeTodoFields(source, [], new Map(), USER);
    expect(owner.fields.map((field) => field.manageable)).toEqual([true, true]);
    expect(member.fields.map((field) => field.manageable)).toEqual([
      false,
      false,
    ]);
  });

  test("fields sit after their anchor in creation order, unanchored ones last", () => {
    const merged = mergeTodoFields(
      source,
      [todoField(ESTIMATE), todoField(OWNER, { afterFieldId: "gone" })],
      new Map(),
      USER
    );
    expect(merged.fields.map((field) => field.id)).toEqual([
      TaskFieldId.make("Col0"),
      TaskFieldId.make(`avz:${ESTIMATE}`),
      TaskFieldId.make("Col1"),
      TaskFieldId.make(`avz:${OWNER}`),
    ]);
    expect(merged.fields[1]).toMatchObject({ origin: "avazal", role: null });
  });

  test("each view shows a field by its override, else its default", () => {
    const merged = mergeTodoFields(
      source,
      [todoField(ESTIMATE, { defaultVisible: false, views: { All: true } })],
      new Map(),
      USER
    );
    expect(merged.views.map((entry) => entry.columns)).toEqual([
      [
        { fieldId: "Col1", visible: true },
        { fieldId: "Col0", visible: true },
        { fieldId: `avz:${ESTIMATE}`, visible: true },
      ],
      [
        { fieldId: "Col0", visible: true },
        { fieldId: `avz:${ESTIMATE}`, visible: false },
      ],
    ]);
  });

  test("values join tasks by work item", () => {
    const merged = mergeTodoFields(
      source,
      [todoField(ESTIMATE)],
      new Map([[WORK, { [`avz:${ESTIMATE}`]: { _tag: "Number", value: 3 } }]]),
      USER
    );
    expect(merged.tasks[0]?.values).toEqual({
      Col0: { _tag: "Text", rich: { blocks: [] } },
      [`avz:${ESTIMATE}`]: { _tag: "Number", value: 3 },
    });
  });

  test("a synced field is its Slack column, managed by its creator", () => {
    const fields = [todoField(ESTIMATE, { slackColumnId: "Col1" })];
    const mine = mergeTodoFields(source, fields, new Map(), USER);
    const theirs = mergeTodoFields(source, fields, new Map(), {
      userId: "someone",
      listOwner: false,
    });
    expect(mine.fields.map((field) => field.id)).toEqual([
      TaskFieldId.make("Col0"),
      TaskFieldId.make("Col1"),
    ]);
    expect(mine.fields[1]).toMatchObject({
      origin: "source",
      manageable: true,
    });
    expect(mine.fields[0]?.manageable).toBe(false);
    expect(theirs.fields[1]?.manageable).toBe(false);
  });

  test("while copying, the field stays in Avazal and hides its Slack column", () => {
    const merged = mergeTodoFields(
      source,
      [
        todoField(ESTIMATE, {
          type: { _tag: "Text" },
          slackColumnId: "Col0",
          sync: { state: "copying", done: 1, total: 2 },
        }),
      ],
      new Map(),
      USER
    );
    expect(merged.fields.map((field) => field.id)).toEqual([
      TaskFieldId.make("Col1"),
      TaskFieldId.make(`avz:${ESTIMATE}`),
    ]);
    expect(merged.fields[1]).toMatchObject({
      origin: "avazal",
      sync: { state: "copying", done: 1, total: 2 },
    });
    expect(merged.views[1]?.columns).toEqual([
      { fieldId: `avz:${ESTIMATE}`, visible: true },
    ]);
    expect(merged.tasks[0]?.values[`avz:${ESTIMATE}`]).toEqual({
      _tag: "Text",
      rich: { blocks: [] },
    });
  });

  test("fields carry their visibility and whether this viewer manages them", () => {
    const fields = [
      todoField(ESTIMATE, { defaultVisible: false, views: { All: true } }),
    ];
    const mine = mergeTodoFields(source, fields, new Map(), USER);
    const theirs = mergeTodoFields(source, fields, new Map(), {
      userId: "someone",
      listOwner: false,
    });
    expect(mine.fields[1]).toMatchObject({
      visibility: { byDefault: false, views: { All: true } },
      manageable: true,
    });
    expect(theirs.fields[1]?.manageable).toBe(false);
  });
});
