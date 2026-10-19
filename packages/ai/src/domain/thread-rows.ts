import type {
  SenderOverride,
  StoredTab,
  Tab,
  TabCounts,
  ThreadRow,
} from "@avazal/schema/mail-ai";
import { displayName, parseAddress } from "./address";
import { threadTab } from "./tabs";

export interface ThreadFacts {
  readonly accountId: string;
  readonly counterpart: string;
  readonly id: string;
  readonly lastMessageAt: Date;
  readonly latestInboundTab: StoredTab | null;
  readonly override: SenderOverride | null;
  readonly ownerSentLastAt: Date | null;
  readonly snippet: string;
  readonly subject: string;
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
  return {
    id: facts.id,
    accountId: facts.accountId,
    subject: facts.subject,
    snippet: facts.snippet,
    from: displayName(sender),
    fromEmail: sender.email,
    unread: facts.unread,
    lastMessageAt: facts.lastMessageAt,
    tab,
    ...(tab === "waiting" && facts.ownerSentLastAt !== null
      ? { waiting: { since: facts.ownerSentLastAt, typicalReplyHours: null } }
      : {}),
  };
};

const emptyCounts = (): Record<Tab, number> => ({
  needs_reply: 0,
  waiting: 0,
  updates: 0,
  other: 0,
});

export const tabPage = (
  threads: readonly ThreadFacts[],
  now: Date,
  tab: Tab,
  limit: number
): { readonly counts: TabCounts; readonly threads: readonly ThreadRow[] } => {
  const rows = threads.flatMap((facts) => toThreadRow(facts, now) ?? []);
  const counts = emptyCounts();
  for (const row of rows) {
    counts[row.tab] += 1;
  }
  return {
    counts,
    threads: rows.filter((row) => row.tab === tab).slice(0, limit),
  };
};
