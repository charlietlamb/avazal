import { describe, expect, test } from "bun:test";
import {
  DraftId,
  type DraftStatusTag,
  SmartLabelId,
  type StoredTab,
} from "@avazal/schema/mail/ai";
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
  tab: StoredTab,
  draft?: DraftStatusTag
): ThreadFacts => ({
  id,
  accountId: "macc_one",
  counterpart: `${id}@example.com`,
  draft:
    draft === undefined
      ? undefined
      : { id: DraftId.make(`mdrf_${id}`), status: draft, gaps: 0, preview: "" },
  labels: [],
  lastMessageAt: minutesAgo(minutes),
  latestInboundTab: tab,
  messageCount: 1,
  override: null,
  ownerSentLastAt: null,
  snippet: "",
  typicalReplyHours: null,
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
  label: undefined,
  folder: undefined,
  limit: 100,
  ...overrides,
});

const ids = (threads: readonly { readonly id: string }[]) =>
  threads.map(({ id }) => id);

describe("inboxRows drafts folder", () => {
  test("lists threads with a ready or stale draft across tabs, newest first", () => {
    const rows = inboxRows(THREADS, NOW, view({ folder: "drafts" }), []);

    expect(ids(rows.threads)).toEqual(["ready", "stale", "older"]);
  });

  test("honors the limit", () => {
    const rows = inboxRows(
      THREADS,
      NOW,
      view({ folder: "drafts", limit: 2 }),
      []
    );

    expect(ids(rows.threads)).toEqual(["ready", "stale"]);
  });

  test("counts drafted threads whatever the view", () => {
    expect(
      inboxRows(THREADS, NOW, view({ tab: "other" }), []).draftedThreads
    ).toBe(3);
    expect(
      inboxRows([], NOW, view({ folder: "drafts" }), []).draftedThreads
    ).toBe(0);
  });

  test("an unsorted thread waits in Other with a sorting mark", () => {
    const row = toThreadRow(awaiting, NOW);
    expect([row?.tab, row?.sorting]).toEqual(["other", true]);
  });

  test("an override or an owner reply already decides the tab", () => {
    expect([
      toThreadRow(
        { ...awaiting, override: { _tag: "Move", tab: "needs_reply" } },
        NOW
      )?.sorting,
      toThreadRow({ ...awaiting, ownerSentLastAt: minutesAgo(5) }, NOW)
        ?.sorting,
    ]).toEqual([undefined, undefined]);
  });

  test("a waiting row shows the contact's typical reply time", () => {
    expect(
      toThreadRow(
        {
          ...thread("asked", 1, "needs_reply"),
          ownerSentLastAt: minutesAgo(60 * 50),
          typicalReplyHours: 4,
        },
        NOW
      )?.waiting
    ).toEqual({ since: minutesAgo(60 * 50), typicalReplyHours: 4 });
  });

  test("counts unread threads per tab and per label beside the totals", () => {
    const customers = SmartLabelId.make("slbl_customers");
    const investors = SmartLabelId.make("slbl_investors");
    const rows = inboxRows(
      [
        {
          ...thread("labelled", 1, "needs_reply"),
          unread: true,
          labels: [customers],
        },
        { ...thread("update", 2, "updates"), unread: true },
        thread("read", 3, "needs_reply"),
      ],
      NOW,
      view({}),
      [customers, investors]
    );

    expect([rows.counts, rows.unreadCounts]).toEqual([
      { needs_reply: 2, waiting: 0, updates: 1, other: 0 },
      { needs_reply: 1, waiting: 0, updates: 1, other: 0 },
    ]);
    expect([
      Object.entries(rows.labelCounts),
      Object.entries(rows.labelUnreadCounts),
    ]).toEqual([
      [
        ["slbl_customers", 1],
        ["slbl_investors", 0],
      ],
      [
        ["slbl_customers", 1],
        ["slbl_investors", 0],
      ],
    ]);
  });

  test("leaves tab views and counts unchanged", () => {
    const rows = inboxRows(THREADS, NOW, view({}), []);

    expect(ids(rows.threads)).toEqual(["ready", "plain"]);
    expect(rows.counts).toEqual({
      needs_reply: 2,
      waiting: 0,
      updates: 2,
      other: 1,
    });
  });
});

describe("inboxRows all view", () => {
  test("lists every tab together, newest first, and still counts each tab", () => {
    const rows = inboxRows(THREADS, NOW, view({ tab: "all" }), []);

    expect([ids(rows.threads), rows.counts]).toEqual([
      ["ready", "plain", "stale", "failed", "older"],
      { needs_reply: 2, waiting: 0, updates: 2, other: 1 },
    ]);
  });

  test("a label view ignores the tab", () => {
    const investors = SmartLabelId.make("slbl_investors");
    const labelled = { ...thread("funded", 1, "updates"), labels: [investors] };
    const rows = inboxRows(
      [labelled, ...THREADS],
      NOW,
      view({ tab: "all", label: investors }),
      [investors]
    );

    expect(ids(rows.threads)).toEqual(["funded"]);
  });
});
