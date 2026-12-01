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

  test("counts unread threads per tab beside the totals", () => {
    const rows = inboxRows(
      [
        { ...thread("asked", 1, "needs_reply"), unread: true },
        { ...thread("update", 2, "updates"), unread: true },
        thread("read", 3, "needs_reply"),
      ],
      view({})
    );

    expect([rows.counts, rows.unreadCounts]).toEqual([
      { needs_reply: 2, updates: 1, other: 0 },
      { needs_reply: 1, updates: 1, other: 0 },
    ]);
  });

  test("leaves tab views and counts unchanged", () => {
    const rows = inboxRows(THREADS, view({}));

    expect(ids(rows.threads)).toEqual(["ready", "plain"]);
    expect(rows.counts).toEqual({ needs_reply: 2, updates: 2, other: 1 });
  });
});

describe("inboxRows sent folder and mailboxes", () => {
  const second = {
    ...thread("second", 6, "needs_reply"),
    accountId: "macc_two",
  };
  const sent = { ...thread("sent", 7, "other"), ownerSentLast: true };

  test("lists threads the owner answered last", () => {
    const rows = inboxRows([...THREADS, sent], view({ folder: "sent" }));

    expect(ids(rows.threads)).toEqual(["sent"]);
  });

  test("scopes rows and counts to one mailbox", () => {
    const rows = inboxRows([...THREADS, second], view({ mailbox: "macc_two" }));

    expect([ids(rows.threads), rows.counts]).toEqual([
      ["second"],
      { needs_reply: 1, updates: 0, other: 0 },
    ]);
  });

  test("counts needs-reply threads per mailbox across every mailbox", () => {
    const rows = inboxRows([...THREADS, second], view({ mailbox: "macc_two" }));

    expect([...rows.needsReplyByMailbox]).toEqual([
      ["macc_one", 2],
      ["macc_two", 1],
    ]);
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
