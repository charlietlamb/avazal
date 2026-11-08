import { describe, expect, test } from "bun:test";
import type { ThreadRow } from "@avazal/schema/mail/ai";
import { readerPosition } from "@/mail/reader/reader-position";

const NOW = new Date(2026, 9, 21, 10, 15);

const row = (id: string, day: number, waitingSince?: Date): ThreadRow => ({
  id,
  accountId: "acc",
  subject: id,
  snippet: "",
  from: id,
  fromEmail: `${id}@x.example`,
  unread: false,
  lastMessageAt: new Date(2026, 9, day, 9),
  messageCount: 1,
  tab: waitingSince ? "waiting" : "needs_reply",
  labels: [],
  ...(waitingSince
    ? { waiting: { since: waitingSince, typicalReplyHours: 24 } }
    : {}),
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

  test("the waiting view counts the longest wait first", () => {
    expect(
      readerPosition({
        drafts: [],
        id: "late",
        now: NOW,
        sends: [],
        threads: [
          row("early", 21, new Date(2026, 9, 17)),
          row("late", 21, new Date(2026, 9, 16)),
        ],
        view: { tab: "waiting" },
      })
    ).toEqual({ index: 1, total: 2 });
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
