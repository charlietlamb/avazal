import { describe, expect, test } from "bun:test";
import { ExternalId } from "@avazal/schema/chat-ids";
import type { ListColumn } from "@avazal/schema/chat-lists";
import { Schema } from "effect";
import {
  addBookmarkParams,
  editBookmarkParams,
  toBookmark,
} from "../src/mapping/bookmarks";
import { canvasMeta, isCanvas, isList } from "../src/mapping/canvas";
import { listCellParams, toListColumn, toListItem } from "../src/mapping/lists";
import { eventChanges } from "../src/mapping/to-changes";
import { SurfaceFile } from "../src/schemas/surfaces";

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

describe("lists", () => {
  const columns: readonly ListColumn[] = [
    {
      id: "Col0",
      key: "name",
      name: "Item",
      type: "text",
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
    { id: "Col2", name: "Assignee", type: "user" },
    { id: "Col3", name: "Due", type: "date" },
    { id: "Col4", name: "Points", type: "number" },
    { id: "Col5", name: "Shipped", type: "checkbox" },
    { id: "Col6", name: "Created by", type: "created_by" },
    { id: "Col7", name: "Attachment", type: "attachment" },
  ].map(toListColumn);

  test("maps column kinds and options", () => {
    expect(
      columns.map((column) => [column.kind, column.editable, column.primary])
    ).toEqual([
      ["text", true, true],
      ["select", true, false],
      ["person", true, false],
      ["date", true, false],
      ["number", true, false],
      ["checkbox", true, false],
      ["person", false, false],
      ["other", false, false],
    ]);
    expect(columns[1]?.options).toEqual([
      { id: "Opt1", label: "Done", color: "green" },
      { id: "Opt2", label: "In progress", color: null },
    ]);
  });

  test("maps cells by column kind", () => {
    expect(
      toListItem(columns, {
        id: "Rec1",
        fields: [
          { column_id: "Col0", text: "Rate card in billing settings" },
          { column_id: "Col1", select: ["Opt1"] },
          { column_id: "Col2", user: ["U0DANIEL"] },
          { column_id: "Col3", date: ["2026-10-14"] },
          { column_id: "Col4", number: [3] },
          { column_id: "Col5", checkbox: true },
          { column_id: "Col6", value: "U0MAYA" },
        ],
      })
    ).toEqual({
      id: id("Rec1"),
      cells: {
        Col0: { _tag: "Text", text: "Rate card in billing settings" },
        Col1: { _tag: "Select", optionIds: ["Opt1"] },
        Col2: { _tag: "Person", memberIds: [id("U0DANIEL")] },
        Col3: { _tag: "Date", date: "2026-10-14" },
        Col4: { _tag: "Number", value: 3 },
        Col5: { _tag: "Checkbox", checked: true },
        Col6: { _tag: "Person", memberIds: [id("U0MAYA")] },
        Col7: { _tag: "Empty" },
      },
    });
  });

  test("builds update cells and refuses the wrong shape", () => {
    expect(
      listCellParams(columns[1], "Rec1", {
        _tag: "Select",
        optionIds: ["Opt2"],
      })
    ).toEqual({
      _tag: "Cell",
      cell: { row_id: "Rec1", column_id: "Col1", select: ["Opt2"] },
    });
    expect(
      listCellParams(columns[0], "Rec1", { _tag: "Text", text: "Hi" })
    ).toEqual({
      _tag: "Cell",
      cell: {
        row_id: "Rec1",
        column_id: "Col0",
        rich_text: [
          {
            type: "rich_text",
            elements: [
              {
                type: "rich_text_section",
                elements: [{ type: "text", text: "Hi" }],
              },
            ],
          },
        ],
      },
    });
    expect(listCellParams(columns[3], "Rec1", { _tag: "Empty" })).toEqual({
      _tag: "Cell",
      cell: { row_id: "Rec1", column_id: "Col3", date: [] },
    });
    expect(
      listCellParams(columns[3], "Rec1", { _tag: "Checkbox", checked: true })
    ).toEqual({ _tag: "Refused", reason: "Due takes a date value" });
    expect(
      listCellParams(columns[6], "Rec1", {
        _tag: "Person",
        memberIds: [id("U1")],
      })
    ).toEqual({
      _tag: "Refused",
      reason: "This column can only change in Slack",
    });
    expect(listCellParams(undefined, "Rec1", { _tag: "Empty" })).toEqual({
      _tag: "Refused",
      reason: "This column no longer exists",
    });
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
