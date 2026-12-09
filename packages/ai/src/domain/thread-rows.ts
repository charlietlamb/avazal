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
import {
  MailAccountWireId,
  MailThreadWireId,
} from "@avazal/schema/mail/wire-ids";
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
  readonly snippet: string;
  readonly sorting: boolean;
  readonly subject: string;
  readonly unread: boolean;
}

export const toThreadRow = (facts: ThreadFacts): ThreadRow => {
  const sender = parseAddress(facts.counterpart);
  return {
    id: MailThreadWireId.make(facts.id),
    accountId: MailAccountWireId.make(facts.accountId),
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
  };
};

export interface InboxView {
  readonly after?: ThreadKey;
  readonly folder: Folder | undefined;
  readonly limit: number;
  readonly mailbox?: string;
  readonly tab: InboxTab;
}

export interface InboxRows {
  readonly counts: TabCounts;
  readonly draftedThreads: number;
  readonly needsReplyByMailbox: ReadonlyMap<string, number>;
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

const inView = (view: InboxView) => (facts: ThreadFacts) => {
  const row = toThreadRow(facts);
  switch (view.folder) {
    case "drafts":
      return hasOpenDraft(row);
    case "sent":
      return facts.ownerSentLast;
    default:
      return view.tab === "all" || row.tab === view.tab;
  }
};

const inMailbox = (view: InboxView) => (facts: ThreadFacts) =>
  view.mailbox === undefined || facts.accountId === view.mailbox;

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

const needsReplyByMailbox = (rows: readonly ThreadRow[]) => {
  const counts = new Map<string, number>();
  for (const row of rows) {
    if (row.tab === "needs_reply") {
      counts.set(row.accountId, (counts.get(row.accountId) ?? 0) + 1);
    }
  }
  return counts;
};

export const inboxRows = (
  threads: readonly ThreadFacts[],
  view: InboxView
): InboxRows => {
  const scoped = threads.filter(inMailbox(view));
  const rows = scoped.map(toThreadRow);
  return {
    counts: tally(rows),
    unreadCounts: tally(rows.filter((row) => row.unread)),
    draftedThreads: rows.filter(hasOpenDraft).length,
    needsReplyByMailbox: needsReplyByMailbox(threads.map(toThreadRow)),
    threads: threadsInView(scoped.filter(inView(view)).map(toThreadRow), view),
  };
};
