import type { SidebarRow } from "@avazal/schema/chat/api/read";
import { isDirect, type Members } from "@/chat/directory/chat-directory";
import type { ThreadRowModel } from "@/chat/messages/thread-rows";
import type { ShownActivityTab } from "@/chat/view/chat-view";

export type ConversationGroupKind =
  | "mentions"
  | "direct"
  | "channels"
  | "external"
  | "apps"
  | "recent"
  | "muted";

export type ActivityGroupKind = ConversationGroupKind | "threads";

export interface ConversationGroup {
  readonly kind: ConversationGroupKind;
  readonly rows: readonly SidebarRow[];
}

interface ThreadsGroup {
  readonly kind: "threads";
  readonly threads: readonly ThreadRowModel[];
}

export type ActivityGroup = ConversationGroup | ThreadsGroup;

export type ActivityItem =
  | { readonly kind: "conversation"; readonly row: SidebarRow }
  | { readonly kind: "thread"; readonly row: ThreadRowModel };

export const ACTIVITY_GROUP_LABEL: Record<ActivityGroupKind, string> = {
  mentions: "Mentions",
  direct: "Direct messages",
  threads: "Threads",
  channels: "Channels",
  external: "External connections",
  apps: "Apps",
  recent: "Recently read",
  muted: "Muted",
};

const ORDER: readonly ActivityGroupKind[] = [
  "mentions",
  "direct",
  "threads",
  "channels",
  "external",
  "apps",
  "recent",
  "muted",
];

const RECENT_LIMIT = 5;

const isApp = (row: SidebarRow, members: Members) => {
  const id = row.conversation.dmMemberId;
  const kind = id === null ? undefined : members.get(id)?.kind;
  return kind !== undefined && kind !== "person";
};

const kindOf = (row: SidebarRow, members: Members): ConversationGroupKind => {
  if (isApp(row, members)) {
    return "apps";
  }
  if (isDirect(row.conversation)) {
    return "direct";
  }
  if (row.mentions > 0) {
    return "mentions";
  }
  if (row.muted) {
    return "muted";
  }
  return row.conversation.shared === "none" ? "channels" : "external";
};

const isUnreadRow = (row: SidebarRow) =>
  row.mentions > 0 || (row.unread > 0 && !(row.muted || row.closed));

const isListed = (row: SidebarRow) =>
  !(row.conversation.archived || (isDirect(row.conversation) && row.closed));

const FILTERS: Record<
  ShownActivityTab,
  (row: SidebarRow, members: Members) => boolean
> = {
  unread: (row) => isUnreadRow(row) || (row.unread > 0 && row.muted),
  dms: (row, members) =>
    isDirect(row.conversation) && !isApp(row, members) && isListed(row),
  all: isListed,
};

const newestFirst = (left: SidebarRow, right: SidebarRow) =>
  (right.conversation.latestMessageAt?.getTime() ?? 0) -
  (left.conversation.latestMessageAt?.getTime() ?? 0);

const byOrder = (left: ActivityGroup, right: ActivityGroup) =>
  ORDER.indexOf(left.kind) - ORDER.indexOf(right.kind);

// A conversation leaves the list as soon as it is read; the pane keeps it open.
export const conversationGroups = (
  tab: ShownActivityTab,
  rows: readonly SidebarRow[],
  members: Members
): readonly ConversationGroup[] => {
  const listed = rows
    .filter((row) => FILTERS[tab](row, members))
    .toSorted(newestFirst);
  return ORDER.flatMap((kind) => {
    const grouped = listed.filter((row) => kindOf(row, members) === kind);
    return grouped.length === 0 || kind === "threads"
      ? []
      : [{ kind, rows: grouped }];
  });
};

const isQuiet = (groups: readonly ActivityGroup[]) =>
  groups.every((group) => group.kind === "muted");

// Caught up, the list keeps the last few read conversations to jump back to.
const recentGroup = (
  rows: readonly SidebarRow[],
  members: Members
): readonly ConversationGroup[] => {
  const recent = rows
    .filter(
      (row) => isListed(row) && !row.muted && kindOf(row, members) !== "apps"
    )
    .toSorted(newestFirst)
    .slice(0, RECENT_LIMIT);
  return recent.length === 0 ? [] : [{ kind: "recent", rows: recent }];
};

/* One list in priority order: mentions, DMs, followed threads with new
   replies, channels, external connections, apps, then muted. */
export const activityGroups = ({
  conversations,
  members,
  rows,
  tab,
  threads,
}: {
  readonly conversations: readonly ConversationGroup[];
  readonly members: Members;
  readonly rows: readonly SidebarRow[];
  readonly tab: ShownActivityTab;
  readonly threads: readonly ThreadRowModel[];
}): readonly ActivityGroup[] => {
  const listed: readonly ActivityGroup[] =
    tab === "dms" || threads.length === 0
      ? conversations
      : [...conversations, { kind: "threads", threads }];
  const recent =
    tab === "unread" && isQuiet(listed) ? recentGroup(rows, members) : [];
  return [...listed, ...recent].toSorted(byOrder);
};

export const groupItems = (group: ActivityGroup): readonly ActivityItem[] =>
  group.kind === "threads"
    ? group.threads.map((row) => ({ kind: "thread", row }))
    : group.rows.map((row) => ({ kind: "conversation", row }));

export const itemKey = (item: ActivityItem): string =>
  item.kind === "thread" ? item.row.thread.threadId : item.row.conversation.id;

export const isUnreadItem = (item: ActivityItem) =>
  item.kind === "thread" ? item.row.newReplies > 0 : isUnreadRow(item.row);

// Muted starts folded, so it only opens when picked explicitly.
export const FOLDED_BY_DEFAULT: ReadonlySet<ActivityGroupKind> = new Set([
  "muted",
]);

export const shownItems = (
  groups: readonly ActivityGroup[],
  folded: ReadonlySet<ActivityGroupKind>
): readonly ActivityItem[] =>
  groups.flatMap((group) => (folded.has(group.kind) ? [] : groupItems(group)));
