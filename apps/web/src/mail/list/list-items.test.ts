import { describe, expect, test } from "bun:test";
import type { ThreadRow } from "@avazal/schema/mail/ai";
import {
  MailAccountWireId,
  MailThreadWireId,
} from "@avazal/schema/mail/wire-ids";
import { itemHeight, listItems, orderedRows } from "@/mail/list/list-items";

const ZONE = "Europe/London";
const NOW = new Date("2026-10-21T09:15:00.000Z");

const row = (id: string, iso: string): ThreadRow => ({
  id: MailThreadWireId.make(id),
  accountId: MailAccountWireId.make("macc_1"),
  subject: id,
  snippet: "",
  from: id,
  fromEmail: `${id}@example.com`,
  unread: false,
  lastMessageAt: new Date(iso),
  messageCount: 1,
  tab: "needs_reply",
});

const labels = (threads: readonly ThreadRow[]) =>
  listItems(orderedRows(threads, [], []), NOW, ZONE).map((item) =>
    item.kind === "heading" ? `# ${item.label}` : item.id
  );

describe("listItems", () => {
  test("groups newest first under day labels", () => {
    expect(
      labels([
        row("older", "2026-10-19T16:40:00.000Z"),
        row("today", "2026-10-21T08:58:00.000Z"),
        row("yesterday", "2026-10-20T15:12:00.000Z"),
      ])
    ).toEqual([
      "# Today",
      "today",
      "# Yesterday",
      "yesterday",
      "# Monday 19th October",
      "older",
    ]);
  });

  test("headings are 28px first, 36px after, and rows are 40px, 1px apart", () => {
    const items = listItems(
      orderedRows(
        [
          row("a", "2026-10-21T08:00:00.000Z"),
          row("b", "2026-10-20T08:00:00.000Z"),
        ],
        [],
        []
      ),
      NOW,
      ZONE
    );
    expect(items.map(itemHeight)).toEqual([29, 41, 37, 41]);
  });
});
