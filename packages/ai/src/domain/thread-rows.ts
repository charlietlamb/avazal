import type {
  Folder,
  InboxTab,
  Tab,
  TabCounts,
  ThreadDraftSummary,
  ThreadRow,
} from "@avazal/schema/mail/ai";
import type { ThreadKey } from "@avazal/schema/mail/api/inbox";
import { parseAddress } from "@avazal/schema/mail/sending/recipient";
import { displayName } from "./address";

export interface ThreadFacts {
  readonly accountId: string;
  readonly counterpart: string;
  readonly draft: ThreadDraftSummary | undefined;
  readonly id: string;
  readonly lastMessageAt: Date;
  readonly latestInboundTab: Tab | null;
  readonly messageCount: number;
  readonly ownerSentLast: boolean;
  readonly primary: boolean;
  readonly snippet: string;
  readonly sorting: boolean;
  readonly subject: string;
  readonly unread: boolean;
}

export const toThreadRow = (facts: ThreadFacts): ThreadRow => {
  const sender = parseAddress(facts.counterpart);
  return {
    id: facts.id,
    accountId: facts.accountId,
    subject: facts.subject,
    snippet: facts.snippet,
    from: displayName(sender),
    fromEmail: sender.email,
    unread: facts.unread,
    lastMessageAt: facts.lastMessageAt,
    messageCount: facts.messageCount,
    tab: facts.ownerSentLast ? "other" : (facts.latestInboundTab ?? "other"),
    ...(facts.draft === undefined ? {} : { draft: facts.draft }),
    ...(facts.sorting && !facts.ownerSentLast
      ? { sorting: true as const }
      : {}),
    ...(facts.primary ? { primary: true as const } : {}),
  };
};

export interface InboxView {
  readonly after?: ThreadKey;
  readonly folder: Folder | undefined;
  readonly limit: number;
  readonly tab: InboxTab;
}

export interface InboxRows {
  readonly counts: TabCounts;
  readonly draftedThreads: number;
  readonly primaryUnread: number;
  readonly threads: readonly ThreadRow[];
  readonly unreadCounts: TabCounts;
}

const emptyCounts = (): Record<Tab, number> => ({
  needs_reply: 0,
  updates: 0,
  other: 0,
});

const OPEN_DRAFT: ReadonlySet<string> = new Set(["Ready", "Stale"]);

const hasOpenDraft = (row: ThreadRow) =>
  row.draft !== undefined && OPEN_DRAFT.has(row.draft.status);

const inView = (view: InboxView) => (row: ThreadRow) =>
  view.folder === "drafts"
    ? hasOpenDraft(row)
    : view.tab === "all" || row.tab === view.tab;

/* Rows arrive ordered by lastMessageAt descending, then id: the keyset `after` walks that order. */
const isAfter = (key: ThreadKey) => (row: ThreadRow) => {
  const at = row.lastMessageAt.getTime();
  const keyAt = key.lastMessageAt.getTime();
  return at < keyAt || (at === keyAt && row.id > key.id);
};

const threadsInView = (
  rows: readonly ThreadRow[],
  view: InboxView
): readonly ThreadRow[] =>
  (view.after === undefined ? rows : rows.filter(isAfter(view.after))).slice(
    0,
    view.limit
  );

const tally = (rows: readonly ThreadRow[]) => {
  const counts = emptyCounts();
  for (const row of rows) {
    counts[row.tab] += 1;
  }
  return counts;
};

export const inboxRows = (
  threads: readonly ThreadFacts[],
  view: InboxView
): InboxRows => {
  const rows = threads.map(toThreadRow);
  return {
    counts: tally(rows),
    unreadCounts: tally(rows.filter((row) => row.unread)),
    primaryUnread: rows.filter((row) => row.unread && row.primary).length,
    draftedThreads: rows.filter(hasOpenDraft).length,
    threads: threadsInView(rows.filter(inView(view)), view),
  };
};
