import { describe, expect, test } from "bun:test";
import { ExternalId } from "@avazal/schema/chat/ids";
import { plainText } from "@avazal/schema/chat/messages/rich-text";
import { Schema } from "effect";
import { legacyAttachments } from "../../src/mapping/messages/attachments";
import { slackCell, toTask, toTaskField } from "../../src/mapping/tasks/tasks";
import { SlackAttachment } from "../../src/schemas/messages/attachments";
import { ListItems, SlackListColumn } from "../../src/schemas/surfaces";
import real from "../fixtures/list-bug-tracker.json";
import recordUnfurl from "../fixtures/list-record-unfurl.json";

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

describe("a Slack bug tracker list fixture", () => {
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
      "Preview crashes on startup"
    );
    expect(task.values[field("Status").id]).toEqual({
      _tag: "Choices",
      ids: ["Opt0EXAMPLE022"],
    });
    expect(task.values[field("Assignee").id]).toEqual({ _tag: "Empty" });
    expect(task.values[field("Date submitted").id]).toEqual({
      _tag: "Date",
      date: "2026-11-01",
    });
    expect(task.createdBy as string | null).toBe(first.created_by ?? null);
    expect(task.createdAt?.getTime()).toBe(1_793_577_470_000);
  });

  test("decodes object-shaped message, file and channel cells", () => {
    const refColumns = Schema.decodeUnknownSync(Schema.Array(SlackListColumn))([
      { id: "ColMsg", name: "Message", type: "message" },
    ]);
    const { items: refItems } = Schema.decodeUnknownSync(ListItems)({
      items: [
        {
          id: "Rec1",
          fields: [
            {
              column_id: "ColMsg",
              message: [
                {
                  value:
                    "https://example-team.slack.com/archives/C0AM2CY6BB8/p1793000000000100",
                },
                { channel_id: "C0AM2CY6BB8", ts: "1793000000.000200" },
              ],
              attachment: [{ file_id: "F0FILE" }],
              channel: [{ channel_id: "C0OTHER" }],
            },
          ],
        },
      ],
    });
    const [item] = refItems;
    if (item === undefined) {
      throw new Error("no item");
    }
    const value = toTask(refColumns, item).values.ColMsg;
    expect(value?._tag === "Refs" && value.refs.map((ref) => ref.kind)).toEqual(
      ["message", "message", "file", "channel"]
    );
  });

  test("a cell in an unexpected shape empties that cell, not the list", () => {
    const { items: odd } = Schema.decodeUnknownSync(ListItems)({
      items: [
        {
          id: "Rec1",
          fields: [
            { column_id: "Col0EXAMPLE007", select: [{ unexpected: true }] },
            real.items[0]?.fields[1],
          ],
        },
      ],
    });
    const [item] = odd;
    if (item === undefined) {
      throw new Error("no item");
    }
    const task = toTask(columns, item);
    expect(task.values[field("Status").id]).toEqual({ _tag: "Empty" });
    expect(task.values[field("Name").id]?._tag).toBe("Text");
  });

  test("maps a shared list record link to a task preview", () => {
    const [preview] = legacyAttachments([
      Schema.decodeUnknownSync(SlackAttachment)(recordUnfurl),
    ]);
    if (preview?._tag !== "TaskPreview") {
      throw new Error(`expected a task preview, got ${preview?._tag}`);
    }
    const fieldNamed = (name: string) =>
      preview.fields.find((entry) => entry.name === name)?.id ?? "";
    const name = preview.task.values[fieldNamed("Name")];
    expect({
      url: preview.url,
      sourceId: preview.sourceId as string,
      sourceTitle: preview.sourceTitle,
      id: preview.task.id as string,
      title: name?._tag === "Text" ? plainText(name.rich) : null,
      severity: preview.task.values[fieldNamed("Severity")],
      submittedBy: preview.task.values[fieldNamed("Submitted by")],
      assignee: preview.task.values[fieldNamed("Assignee")],
    }).toEqual({
      url: recordUnfurl.original_url,
      sourceId: "F0EXAMPLE090",
      sourceTitle: "Sample Workspace",
      id: "Rec0EXAMPLE032",
      title: "Preview crashes on startup",
      severity: { _tag: "Choices", ids: ["Opt0EXAMPLE023"] },
      submittedBy: { _tag: "People", ids: [ExternalId.make("U0EXAMPLE034")] },
      assignee: { _tag: "Empty" },
    });
  });

  test("a list record that doesn't decode keeps the plain unfurl", () => {
    const [fallback] = legacyAttachments([
      Schema.decodeUnknownSync(SlackAttachment)({
        ...recordUnfurl,
        list_record: { record: {} },
      }),
    ]);
    expect(fallback?._tag).toBe("Unfurl");
  });

  test("writes a status change in Slack's select shape", () => {
    expect(
      slackCell(
        columns.find((column) => column.name === "Status"),
        { _tag: "Choices", ids: ["Opt0EXAMPLE021"] }
      )
    ).toEqual({
      _tag: "Cell",
      cell: { column_id: "Col0EXAMPLE007", select: ["Opt0EXAMPLE021"] },
    });
  });
});
