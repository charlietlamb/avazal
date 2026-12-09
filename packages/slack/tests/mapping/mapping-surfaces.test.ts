import { describe, expect, test } from "bun:test";
import { ExternalId } from "@avazal/schema/chat/ids";
import { ChoiceOptionId, optionsOf } from "@avazal/schema/tasks/tasks";
import { Schema } from "effect";
import {
  addBookmarkParams,
  editBookmarkParams,
  toBookmark,
} from "../../src/mapping/conversations/bookmarks";
import {
  canvasMeta,
  isCanvas,
  isList,
} from "../../src/mapping/conversations/canvas";
import { eventChanges } from "../../src/mapping/events/to-changes";
import { slackCell, toTask, toTaskField } from "../../src/mapping/tasks/tasks";
import { SurfaceFile } from "../../src/schemas/surfaces";

const id = (value: string) => ExternalId.make(value);
const decodeFile = Schema.decodeUnknownSync(SurfaceFile);

describe("bookmarks", () => {
  test("maps links and folders", () => {
    expect(
      toBookmark({
        id: "Bk01",
        title: "Pilot brief",
        link: "https://notion.so/pilot",
        emoji: ":memo:",
        icon_url: "",
        type: "link",
      })
    ).toEqual({
      id: id("Bk01"),
      kind: "link",
      title: "Pilot brief",
      url: "https://notion.so/pilot",
      emoji: ":memo:",
      iconUrl: null,
      parentId: null,
    });
    expect(
      toBookmark({ id: "Bk02", title: "", type: "folder", parent_id: "Bk00" })
    ).toEqual({
      id: id("Bk02"),
      kind: "folder",
      title: "Untitled",
      url: null,
      emoji: null,
      iconUrl: null,
      parentId: id("Bk00"),
    });
  });

  test("builds add and edit params", () => {
    expect(
      addBookmarkParams(id("C1"), { title: "Docs", url: "https://x.dev" })
    ).toEqual({
      channel_id: id("C1"),
      type: "link",
      title: "Docs",
      link: "https://x.dev",
      emoji: undefined,
    });
    expect(editBookmarkParams(id("C1"), id("Bk01"), { title: "New" })).toEqual({
      channel_id: id("C1"),
      bookmark_id: id("Bk01"),
      title: "New",
      link: undefined,
      emoji: undefined,
    });
  });
});

describe("canvas", () => {
  const canvas = decodeFile({
    id: "F0CANVAS",
    title: "Northwind pilot plan",
    filetype: "quip",
    mode: "canvas",
    user: "U0MAYA",
    last_editor: "U0DANIEL",
    updated: 1_792_900_000,
  });

  test("reads title, editor and edit time", () => {
    expect(isCanvas(canvas)).toBe(true);
    expect(isList(canvas)).toBe(false);
    expect(canvasMeta(canvas)).toEqual({
      title: "Northwind pilot plan",
      editedBy: id("U0DANIEL"),
      editedAt: new Date(1_792_900_000_000),
    });
  });

  test("falls back to the owner and no edit time", () => {
    expect(
      canvasMeta(decodeFile({ id: "F1", name: "notes", user: "U0MAYA" }))
    ).toEqual({ title: "notes", editedBy: id("U0MAYA"), editedAt: null });
  });
});

describe("tasks", () => {
  const columns = [
    {
      id: "Col0",
      key: "name",
      name: "Item",
      type: "rich_text",
      is_primary_column: true,
    },
    {
      id: "Col1",
      name: "Status",
      type: "select",
      options: {
        choices: [
          { value: "Opt1", label: "Done", color: "green" },
          { value: "Opt2", label: "In progress" },
        ],
      },
    },
    { id: "Col2", name: "Assignee", type: "todo_assignee" },
    { id: "Col3", name: "Due", type: "todo_due_date" },
    { id: "Col4", name: "Points", type: "number" },
    { id: "Col5", name: "Completed", type: "todo_completed" },
    { id: "Col6", name: "Created by", type: "created_by" },
    { id: "Col7", name: "Message", type: "message" },
    { id: "Col8", name: "Priority", type: "number" },
    { id: "Col9", name: "Mystery", type: "formula" },
  ];
  const fields = columns.map(toTaskField);

  test("maps column types, roles and options", () => {
    expect(
      fields.map((field) => [field.type._tag, field.role, field.editable])
    ).toEqual([
      ["Text", "title", true],
      ["Choice", "status", true],
      ["Person", "assignee", true],
      ["Date", "due", true],
      ["Number", null, true],
      ["Checkbox", "done", true],
      ["Person", null, false],
      ["Ref", null, true],
      ["Choice", "priority", true],
      ["Unknown", null, false],
    ]);
    expect(fields[1]?.type).toEqual({
      _tag: "Choice",
      variant: "select",
      multi: false,
      options: [
        {
          id: ChoiceOptionId.make("Opt1"),
          label: "Done",
          color: "green",
          group: "done",
        },
        {
          id: ChoiceOptionId.make("Opt2"),
          label: "In progress",
          color: null,
          group: "doing",
        },
      ],
    });
  });

  test("maps numeric priority in rank order without changing Slack values", () => {
    const column = { id: "Priority", name: "Priority", type: "number" };
    const options = optionsOf(toTaskField(column));
    expect(options.map(({ id, label }) => [id, label])).toEqual([
      ["1", "High"],
      ["2", "Medium"],
      ["3", "Low"],
    ]);

    for (const number of [1, 2, 3]) {
      const task = toTask([column], {
        id: "Rec1",
        fields: [{ column_id: column.id, number: [number] }],
      });
      const value = task.values[column.id];
      if (value === undefined) {
        throw new Error("Missing priority value");
      }
      expect(value).toEqual({ _tag: "Choices", ids: [String(number)] });
      expect(slackCell(column, value)).toEqual({
        _tag: "Cell",
        cell: { column_id: column.id, number: [number] },
      });
    }
  });

  test("a single select named Status groups its options by label; other selects stay ungrouped", () => {
    const select = (name: string, labels: readonly string[]) =>
      toTaskField({
        id: "ColS",
        name,
        type: "select",
        options: {
          choices: labels.map((label, index) => ({
            value: `Opt${index}`,
            label,
          })),
        },
      });
    const status = select("Status", [
      "To do",
      "Not started",
      "In progress",
      "Blocked",
      "Done",
      "Won't do",
      "Backlog",
    ]);
    expect(status.role).toBe("status");
    expect(optionsOf(status).map(({ group }) => group)).toEqual([
      "todo",
      "todo",
      "doing",
      null,
      "done",
      "canceled",
      "backlog",
    ]);
    const stage = select("Stage", ["Done"]);
    expect(stage.role).toBeNull();
    expect(optionsOf(stage).map(({ group }) => group)).toEqual([null]);
  });

  test("maps values, refs and item metadata", () => {
    const task = toTask(columns, {
      id: "Rec1",
      date_created: 1_793_000_000,
      created_by: "U0MAYA",
      fields: [
        {
          column_id: "Col0",
          rich_text: [
            {
              type: "rich_text",
              elements: [
                {
                  type: "rich_text_section",
                  elements: [
                    { type: "user", user_id: "U0DANIEL" },
                    { type: "text", text: " check billing" },
                  ],
                },
              ],
            },
          ],
        },
        { column_id: "Col1", select: ["Opt1"] },
        { column_id: "Col2", user: ["U0DANIEL"] },
        { column_id: "Col3", date: ["2026-10-14"] },
        { column_id: "Col4", number: [3] },
        { column_id: "Col5", checkbox: true },
        { column_id: "Col6", value: "U0MAYA" },
        {
          column_id: "Col7",
          message: ["https://acme.slack.com/archives/C0TEAM/p1793000000000100"],
        },
        { column_id: "Col8", number: [2] },
      ],
    });
    expect(task.values.Col0?._tag).toBe("Text");
    expect(task.values).toMatchObject({
      Col1: { _tag: "Choices", ids: ["Opt1"] },
      Col2: { _tag: "People", ids: [id("U0DANIEL")] },
      Col3: { _tag: "Date", date: "2026-10-14" },
      Col4: { _tag: "Number", value: 3 },
      Col5: { _tag: "Checkbox", checked: true },
      Col6: { _tag: "People", ids: [id("U0MAYA")] },
      Col7: {
        _tag: "Refs",
        refs: [
          {
            kind: "message",
            url: "https://acme.slack.com/archives/C0TEAM/p1793000000000100",
            label: null,
          },
        ],
      },
      Col8: { _tag: "Choices", ids: ["2"] },
      Col9: { _tag: "Empty" },
    });
    expect(task.createdBy).toBe(id("U0MAYA"));
    expect(task.createdAt?.toISOString()).toBe("2026-10-26T07:33:20.000Z");
  });

  test("builds cells and refuses values a field can't hold", () => {
    expect(slackCell(columns[1], { _tag: "Choices", ids: ["Opt2"] })).toEqual({
      _tag: "Cell",
      cell: { column_id: "Col1", select: ["Opt2"] },
    });
    expect(slackCell(columns[3], { _tag: "Empty" })).toEqual({
      _tag: "Cell",
      cell: { column_id: "Col3", date: [] },
    });
    expect(slackCell(columns[8], { _tag: "Choices", ids: ["3"] })).toEqual({
      _tag: "Cell",
      cell: { column_id: "Col8", number: [3] },
    });
    expect(slackCell(columns[3], { _tag: "Checkbox", checked: true })).toEqual({
      _tag: "Refused",
      reason: "Due can't hold that value",
    });
    expect(slackCell(columns[6], { _tag: "People", ids: [id("U1")] })).toEqual({
      _tag: "Refused",
      reason: "This field can only change in Slack",
    });
    expect(slackCell(undefined, { _tag: "Empty" })).toEqual({
      _tag: "Refused",
      reason: "This field no longer exists",
    });
  });

  test("writes a pasted message link and clears it", () => {
    const url = "https://acme.slack.com/archives/C0TEAM/p1793000000000100";
    const cell = slackCell(columns[7], {
      _tag: "Refs",
      refs: [{ kind: "message", url, label: null }],
    });
    expect(cell).toEqual({
      _tag: "Cell",
      cell: { column_id: "Col7", message: [url] },
    });
    expect(slackCell(columns[7], { _tag: "Empty" })).toEqual({
      _tag: "Cell",
      cell: { column_id: "Col7", message: [] },
    });
    const written = cell._tag === "Cell" ? cell.cell : {};
    expect(
      toTask(columns, {
        id: "Rec1",
        fields: [{ ...written, column_id: "Col7" }],
      }).values.Col7
    ).toEqual({ _tag: "Refs", refs: [{ kind: "message", url, label: null }] });
  });

  test("edits references, files and channels but keeps canvases read-only", () => {
    const editable = ["reference", "attachment", "channel", "canvas"].map(
      (type) => toTaskField({ id: "ColX", type }).editable
    );
    expect(editable).toEqual([true, true, true, false]);
  });
});

describe("huddles", () => {
  test("a huddle_thread message_changed carries the end of the huddle", () => {
    const room = {
      date_start: 1_792_900_000,
      date_end: 1_792_901_920,
      participant_history: ["U0DANIEL", "U0PRIYA"],
    };
    const result = eventChanges(
      {
        type: "message",
        subtype: "message_changed",
        channel: "C0ENG",
        hidden: true,
        ts: "1792901921.000100",
        event_ts: "1792901921.000100",
        message: {
          type: "message",
          subtype: "huddle_thread",
          ts: "1792900000.000200",
          user: "U0DANIEL",
          text: "",
          room,
        },
        previous_message: {
          type: "message",
          subtype: "huddle_thread",
          ts: "1792900000.000200",
          user: "U0DANIEL",
          text: "",
          room: { ...room, date_end: 0 },
        },
      },
      { authorizedMemberIds: [id("U0DANIEL")], teamId: id("T0") }
    );
    const upserted = result.changes.find(
      (change) => change._tag === "MessageUpserted"
    );
    expect(
      upserted?._tag === "MessageUpserted" ? upserted.message.system : null
    ).toEqual({
      _tag: "huddle",
      startedAt: new Date(1_792_900_000_000),
      endedAt: new Date(1_792_901_920_000),
      memberIds: [id("U0DANIEL"), id("U0PRIYA")],
    });
  });
});
