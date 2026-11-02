import { describe, expect, test } from "bun:test";
import { plainText } from "@avazal/schema/chat-rich-text";
import { Schema } from "effect";
import { slackCell, toTask, toTaskField } from "../src/mapping/tasks";
import { ListItems, SlackListColumn } from "../src/schemas/surfaces";
import real from "./fixtures/list-bug-tracker.json";

const columns = Schema.decodeUnknownSync(Schema.Array(SlackListColumn))(
  real.schema
);
const { items } = Schema.decodeUnknownSync(ListItems)({ items: real.items });
const fields = columns.map(toTaskField);
const field = (name: string) => {
  const found = fields.find((entry) => entry.name === name);
  if (found === undefined) {
    throw new Error(`No ${name} field`);
  }
  return found;
};

describe("a real Slack bug tracker list", () => {
  test("reads single selects, single people and system fields", () => {
    expect(field("Status").type).toMatchObject({
      _tag: "Choice",
      variant: "select",
      multi: false,
    });
    expect(field("Assignee").type).toEqual({ _tag: "Person", multi: false });
    expect(field("Name").role).toBe("title");
    expect(
      [field("Submitted by"), field("Date submitted")].map((entry) => [
        entry.type._tag,
        entry.system,
        entry.editable,
      ])
    ).toEqual([
      ["Person", true, false],
      ["Date", true, false],
    ]);
  });

  test("decodes rich text, selects, creators and item metadata", () => {
    const [first] = items;
    if (first === undefined) {
      throw new Error("fixture has no items");
    }
    const task = toTask(columns, first);
    const name = task.values[field("Name").id];
    expect(name?._tag === "Text" && plainText(name.rich)).toBe(
      "App version 10.12 crashes"
    );
    expect(task.values[field("Status").id]).toEqual({
      _tag: "Choices",
      ids: ["OptLKAALRN6"],
    });
    expect(task.values[field("Assignee").id]).toEqual({ _tag: "Empty" });
    expect(task.values[field("Date submitted").id]).toEqual({
      _tag: "Date",
      date: "2026-11-01",
    });
    expect(task.createdBy as string | null).toBe(first.created_by ?? null);
    expect(task.createdAt?.getTime()).toBe(1_793_577_470_000);
  });

  test("writes a status change in Slack's select shape", () => {
    expect(
      slackCell(
        columns.find((column) => column.name === "Status"),
        { _tag: "Choices", ids: ["OptGRXMI4IB"] }
      )
    ).toEqual({
      _tag: "Cell",
      cell: { column_id: "Col0CDHU5Q0S3", select: ["OptGRXMI4IB"] },
    });
  });
});
