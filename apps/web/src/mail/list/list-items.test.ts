import { describe, expect, test } from "bun:test";
import type { ThreadRow } from "@avazal/schema/mail/ai";
import { itemHeight, listItems, orderedRows } from "@/mail/list/list-items";

const ZONE = "Europe/London";
const NOW = new Date("2026-10-21T09:15:00.000Z");

const row = (
  id: string,
  iso: string,
  extra: Partial<ThreadRow> = {}
): ThreadRow => ({
  id,
  accountId: "macc_1",
  subject: id,
  snippet: "",
  from: id,
  fromEmail: `${id}@example.com`,
  unread: false,
  lastMessageAt: new Date(iso),
  messageCount: 1,
  tab: "needs_reply",
  labels: [],
  ...extra,
});

const labels = (
  view: Parameters<typeof listItems>[0],
  threads: readonly ThreadRow[]
) =>
  listItems(view, orderedRows(view, threads, [], []), NOW, ZONE).map((item) =>
    item.kind === "heading" ? `# ${item.label}` : item.id
  );

describe("listItems", () => {
  test("groups newest first under day labels", () => {
    expect(
      labels({ tab: "all" }, [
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

  test("Waiting groups overdue threads first, oldest first", () => {
    const waitingSince = (hoursAgo: number, typical: number | null) => ({
      tab: "waiting" as const,
      waiting: {
        since: new Date(NOW.getTime() - hoursAgo * 3_600_000),
        typicalReplyHours: typical,
      },
    });
    expect(
      labels({ tab: "waiting" }, [
        row("rachel", "2026-10-21T06:15:00.000Z", waitingSince(3, null)),
        row("owen", "2026-10-17T09:05:00.000Z", waitingSince(96, 24)),
        row("jordan", "2026-10-20T08:30:00.000Z", waitingSince(24, 48)),
        row("nina", "2026-10-16T13:30:00.000Z", waitingSince(120, 24)),
      ])
    ).toEqual(["# Overdue", "nina", "owen", "# Waiting", "jordan", "rachel"]);
  });

  test("headings are 28px first, 40px after, and rows are 36px", () => {
    const items = listItems(
      { tab: "all" },
      orderedRows(
        { tab: "all" },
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
    expect([
      items.map(itemHeight({ tab: "all" })),
      items.map(itemHeight({ folder: "drafts" })),
    ]).toEqual([
      [28, 36, 40, 36],
      [32, 36, 40, 36],
    ]);
  });
});
