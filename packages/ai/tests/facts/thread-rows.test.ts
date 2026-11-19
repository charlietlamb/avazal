import { describe, expect, test } from "bun:test";
import { DraftId, type DraftStatusTag, type Tab } from "@avazal/schema/mail/ai";
import {
  type InboxView,
  inboxRows,
  type ThreadFacts,
  toThreadRow,
} from "../../src/domain/thread-rows";

const NOW = new Date("2026-10-19T12:00:00.000Z");
const minutesAgo = (minutes: number) =>
  new Date(NOW.getTime() - minutes * 60_000);

const thread = (
  id: string,
  minutes: number,
  tab: Tab,
  draft?: DraftStatusTag
): ThreadFacts => ({
  id,
  accountId: "macc_one",
  counterpart: `${id}@example.com`,
  draft:
    draft === undefined
      ? undefined
      : { id: DraftId.make(`mdrf_${id}`), status: draft, gaps: 0, preview: "" },
  lastMessageAt: minutesAgo(minutes),
  latestInboundTab: tab,
  messageCount: 1,
  ownerSentLast: false,
  primary: false,
  snippet: "",
  sorting: false,
  subject: id,
  unread: false,
});

const THREADS = [
  thread("ready", 1, "needs_reply", "Ready"),
  thread("plain", 2, "needs_reply"),
  thread("stale", 3, "other", "Stale"),
  thread("failed", 4, "updates", "Failed"),
  thread("older", 5, "updates", "Ready"),
];

const awaiting: ThreadFacts = {
  ...thread("new", 1, "other"),
  latestInboundTab: null,
  sorting: true,
};

const view = (overrides: Partial<InboxView>): InboxView => ({
  tab: "needs_reply",
  folder: undefined,
  limit: 100,
  ...overrides,
});

const ids = (threads: readonly { readonly id: string }[]) =>
  threads.map(({ id }) => id);

describe("inboxRows drafts folder", () => {
  test("lists threads with a ready or stale draft across tabs, newest first", () => {
    const rows = inboxRows(THREADS, view({ folder: "drafts" }));

    expect(ids(rows.threads)).toEqual(["ready", "stale", "older"]);
  });

  test("honors the limit", () => {
    const rows = inboxRows(THREADS, view({ folder: "drafts", limit: 2 }));

    expect(ids(rows.threads)).toEqual(["ready", "stale"]);
  });

  test("counts drafted threads whatever the view", () => {
    expect(inboxRows(THREADS, view({ tab: "other" })).draftedThreads).toBe(3);
    expect(inboxRows([], view({ folder: "drafts" })).draftedThreads).toBe(0);
  });

  test("an unsorted thread waits in Other with a sorting mark", () => {
    const row = toThreadRow(awaiting);
    expect([row.tab, row.sorting]).toEqual(["other", true]);
  });

  test("an owner reply already decides the tab", () => {
    const row = toThreadRow({
      ...thread("asked", 1, "needs_reply"),
      ownerSentLast: true,
      sorting: true,
    });
    expect([row.tab, row.sorting]).toEqual(["other", undefined]);
  });

  test("counts unread threads per tab, and unread Gmail Primary threads for the badge", () => {
    const rows = inboxRows(
      [
        { ...thread("asked", 1, "needs_reply"), unread: true, primary: true },
        { ...thread("update", 2, "updates"), unread: true },
        { ...thread("read", 3, "needs_reply"), primary: true },
      ],
      view({})
    );

    expect([rows.counts, rows.unreadCounts, rows.primaryUnread]).toEqual([
      { needs_reply: 2, updates: 1, other: 0 },
      { needs_reply: 1, updates: 1, other: 0 },
      1,
    ]);
  });

  test("leaves tab views and counts unchanged", () => {
    const rows = inboxRows(THREADS, view({}));

    expect(ids(rows.threads)).toEqual(["ready", "plain"]);
    expect(rows.counts).toEqual({ needs_reply: 2, updates: 2, other: 1 });
  });
});

describe("inboxRows all view", () => {
  test("lists every tab together, newest first, and still counts each tab", () => {
    const rows = inboxRows(THREADS, view({ tab: "all" }));

    expect([ids(rows.threads), rows.counts]).toEqual([
      ["ready", "plain", "stale", "failed", "older"],
      { needs_reply: 2, updates: 2, other: 1 },
    ]);
  });
});
