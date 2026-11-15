import { describe, expect, test } from "bun:test";
import type { ThreadRow } from "@avazal/schema/mail/ai";
import { readerPosition } from "@/mail/reader/reader-position";

const NOW = new Date(2026, 9, 21, 10, 15);

const row = (id: string, day: number): ThreadRow => ({
  id,
  accountId: "acc",
  subject: id,
  snippet: "",
  from: id,
  fromEmail: `${id}@x.example`,
  unread: false,
  lastMessageAt: new Date(2026, 9, day, 9),
  messageCount: 1,
  tab: "needs_reply",
});

describe("readerPosition", () => {
  test("counts in the order the list shows, newest first", () => {
    expect(
      readerPosition({
        drafts: [],
        id: "b",
        now: NOW,
        sends: [],
        threads: [row("a", 19), row("b", 21), row("c", 20)],
        view: { tab: "all" },
      })
    ).toEqual({ index: 1, total: 3 });
  });

  test("a thread outside the list has no position", () => {
    expect(
      readerPosition({
        drafts: [],
        id: "gone",
        now: NOW,
        sends: [],
        threads: [row("a", 19)],
        view: { tab: "all" },
      })
    ).toBeNull();
  });
});
