import type {
  Folder,
  InboxTab,
  SenderOverride,
  SmartLabelId,
  StoredTab,
  Tab,
  TabCounts,
  ThreadDraftSummary,
  ThreadRow,
} from "@avazal/schema/mail/ai";
import type { ThreadKey } from "@avazal/schema/mail/api/inbox";
import { parseAddress } from "@avazal/schema/mail/sending/recipient";
import { displayName } from "./address";
import { threadTab } from "./labels/tabs";

export interface ThreadFacts {
  readonly accountId: string;
  readonly counterpart: string;
  readonly draft: ThreadDraftSummary | undefined;
  readonly id: string;
  readonly labels: readonly SmartLabelId[];
  readonly lastMessageAt: Date;
  readonly latestInboundTab: StoredTab | null;
  readonly messageCount: number;
  readonly override: SenderOverride | null;
  readonly ownerSentLastAt: Date | null;
  readonly snippet: string;
  readonly sorting: boolean;
  readonly subject: string;
  readonly typicalReplyHours: number | null;
  readonly unread: boolean;
}

export const toThreadRow = (
  facts: ThreadFacts,
  now: Date
): ThreadRow | null => {
  const tab = threadTab({
    override: facts.override,
    ownerSentLastAt: facts.ownerSentLastAt,
    latestInboundTab: facts.latestInboundTab,
    now,
  });
  if (tab === null) {
    return null;
  }
  const sender = parseAddress(facts.counterpart);
  const awaitingModel =
    facts.sorting && facts.override === null && facts.ownerSentLastAt === null;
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
    tab,
    labels: facts.labels,
    ...(tab === "waiting" && facts.ownerSentLastAt !== null
      ? {
          waiting: {
            since: facts.ownerSentLastAt,
            typicalReplyHours: facts.typicalReplyHours,
          },
        }
      : {}),
    ...(facts.draft === undefined ? {} : { draft: facts.draft }),
    ...(awaitingModel ? { sorting: true as const } : {}),
  };
};

const SKIPPED_AS = { _tag: "Move", tab: "updates" } as const;

export const shownThreadRow = (facts: ThreadFacts, now: Date) =>
  toThreadRow(facts, now) ??
  toThreadRow({ ...facts, override: SKIPPED_AS }, now);

export interface InboxView {
  readonly after?: ThreadKey;
  readonly folder: Folder | undefined;
  readonly label: SmartLabelId | undefined;
  readonly limit: number;
  readonly tab: InboxTab;
}

export interface InboxRows {
  readonly counts: TabCounts;
  readonly draftedThreads: number;
  readonly labelCounts: Readonly<Record<SmartLabelId, number>>;
  readonly labelUnreadCounts: Readonly<Record<SmartLabelId, number>>;
  readonly threads: readonly ThreadRow[];
  readonly unreadCounts: TabCounts;
}

const emptyCounts = (): Record<Tab, number> => ({
  needs_reply: 0,
  waiting: 0,
  updates: 0,
  other: 0,
});

const OPEN_DRAFT: ReadonlySet<string> = new Set(["Ready", "Stale"]);

const hasOpenDraft = (row: ThreadRow) =>
  row.draft !== undefined && OPEN_DRAFT.has(row.draft.status);

const inView = (view: InboxView) => (row: ThreadRow) => {
  if (view.folder === "drafts") {
    return hasOpenDraft(row);
  }
  if (view.label !== undefined) {
    return row.labels.includes(view.label);
  }
  return view.tab === "all" || row.tab === view.tab;
};

/* Rows arrive ordered by lastMessageAt descending, then id: the keyset `after` walks that order. */
const isAfter = (key: ThreadKey) => (row: ThreadRow) => {
  const at = row.lastMessageAt.getTime();
  const keyAt = key.lastMessageAt.getTime();
  return at < keyAt || (at === keyAt && row.id > key.id);
};

export const threadsInView = (
  rows: readonly ThreadRow[],
  view: InboxView
): readonly ThreadRow[] =>
  (view.after === undefined ? rows : rows.filter(isAfter(view.after))).slice(
    0,
    view.limit
  );

export const inboxRows = (
  threads: readonly ThreadFacts[],
  now: Date,
  view: InboxView,
  ownLabels: readonly SmartLabelId[]
): InboxRows => {
  const owned = new Set(ownLabels);
  const rows = threads.flatMap((facts) => {
    const row = toThreadRow(facts, now);
    return row === null
      ? []
      : [{ ...row, labels: row.labels.filter((id) => owned.has(id)) }];
  });
  const tally = (counted: readonly ThreadRow[]) => {
    const counts = emptyCounts();
    const labelCounts: Record<SmartLabelId, number> = Object.fromEntries(
      ownLabels.map((id) => [id, 0])
    );
    for (const row of counted) {
      counts[row.tab] += 1;
      for (const id of row.labels) {
        labelCounts[id] = (labelCounts[id] ?? 0) + 1;
      }
    }
    return { counts, labelCounts };
  };
  const all = tally(rows);
  const unread = tally(rows.filter((row) => row.unread));
  return {
    counts: all.counts,
    unreadCounts: unread.counts,
    draftedThreads: rows.filter(hasOpenDraft).length,
    labelCounts: all.labelCounts,
    labelUnreadCounts: unread.labelCounts,
    threads: threadsInView(rows.filter(inView(view)), view),
  };
};
