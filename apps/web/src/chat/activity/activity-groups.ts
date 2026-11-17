import type {
  SidebarPage,
  SidebarRow,
  ThreadsPage,
} from "@avazal/schema/chat/api/read";
import type { ConversationId } from "@avazal/schema/chat/ids";
import {
  isDirect,
  type Members,
  membersById,
} from "@/chat/directory/chat-directory";
import type { ChatView, ShownActivityTab } from "@/chat/view/chat-view";

export type ActivityGroupKind = "direct" | "channels" | "apps" | "muted";

export interface ActivityGroup {
  readonly kind: ActivityGroupKind;
  readonly rows: readonly SidebarRow[];
}

export interface ActivityScope {
  readonly members: Members;
  readonly threaded: ReadonlySet<ConversationId>;
}

export const ACTIVITY_GROUP_LABEL: Record<ActivityGroupKind, string> = {
  direct: "Mentions & DMs",
  channels: "Channels",
  apps: "Apps",
  muted: "Muted",
};

const ORDER: readonly ActivityGroupKind[] = [
  "direct",
  "channels",
  "apps",
  "muted",
];

const isApp = (row: SidebarRow, members: Members) => {
  const id = row.conversation.dmMemberId;
  const kind = id === null ? undefined : members.get(id)?.kind;
  return kind !== undefined && kind !== "person";
};

const hasNewReplies = (row: SidebarRow, { threaded }: ActivityScope) =>
  threaded.has(row.conversation.id);

const kindOf = (row: SidebarRow, scope: ActivityScope): ActivityGroupKind => {
  if (isApp(row, scope.members)) {
    return "apps";
  }
  if (row.mentions > 0 || isDirect(row.conversation)) {
    return "direct";
  }
  return row.muted && !hasNewReplies(row, scope) ? "muted" : "channels";
};

export const isUnreadRow = (row: SidebarRow) =>
  row.mentions > 0 || (row.unread > 0 && !(row.muted || row.closed));

const needsAttention = (row: SidebarRow, scope: ActivityScope) =>
  isUnreadRow(row) || hasNewReplies(row, scope);

const isListed = (row: SidebarRow) =>
  !(row.conversation.archived || (isDirect(row.conversation) && row.closed));

export type ConversationTab = Exclude<ShownActivityTab, "threads">;

export const isConversationTab = (
  tab: ShownActivityTab
): tab is ConversationTab => tab !== "threads";

// Each conversation tab is a filter over the same conversation list.
const FILTERS: Record<
  ConversationTab,
  (row: SidebarRow, scope: ActivityScope) => boolean
> = {
  unread: (row, scope) =>
    needsAttention(row, scope) || (row.unread > 0 && row.muted),
  mentions: (row) => row.mentions > 0,
  dms: (row, { members }) =>
    isDirect(row.conversation) &&
    !isApp(row, members) &&
    row.unread > 0 &&
    !row.closed,
  all: isListed,
};

export const threadedConversations = (
  page: ThreadsPage | null | undefined
): ReadonlySet<ConversationId> =>
  new Set(
    (page?.threads ?? [])
      .filter((thread) => thread.newReplies > 0)
      .map((thread) => thread.root.conversationId)
  );

export const tabCount = (
  tab: ConversationTab,
  rows: readonly SidebarRow[],
  scope: ActivityScope
): number | null => {
  if (tab === "all") {
    return null;
  }
  const counted = tab === "unread" ? needsAttention : FILTERS[tab];
  return rows.filter((row) => counted(row, scope)).length;
};

const newestFirst = (left: SidebarRow, right: SidebarRow) =>
  (right.conversation.latestMessageAt?.getTime() ?? 0) -
  (left.conversation.latestMessageAt?.getTime() ?? 0);

// A conversation leaves the list as soon as it is read; the pane keeps it open.
export const activityGroups = (
  tab: ConversationTab,
  rows: readonly SidebarRow[],
  scope: ActivityScope
): readonly ActivityGroup[] => {
  const listed = rows
    .filter((row) => FILTERS[tab](row, scope))
    .toSorted(newestFirst);
  return ORDER.flatMap((kind) => {
    const grouped = listed.filter((row) => kindOf(row, scope) === kind);
    return grouped.length === 0 ? [] : [{ kind, rows: grouped }];
  });
};

// Muted starts folded, so it only opens when picked explicitly.
export const FOLDED_BY_DEFAULT: ReadonlySet<ActivityGroupKind> = new Set([
  "muted",
]);

export const shownRows = (
  groups: readonly ActivityGroup[],
  folded: ReadonlySet<ActivityGroupKind>
): readonly SidebarRow[] =>
  groups.flatMap((group) => (folded.has(group.kind) ? [] : group.rows));

export const openConversationId = (
  tab: ConversationTab,
  requested: ConversationId | undefined,
  rows: readonly SidebarRow[],
  scope: ActivityScope
): ConversationId | null =>
  requested ??
  shownRows(activityGroups(tab, rows, scope), FOLDED_BY_DEFAULT)[0]
    ?.conversation.id ??
  null;

export const viewConversationId = (
  view: ChatView,
  page: Pick<SidebarPage, "members" | "rows"> | null | undefined,
  threads: ThreadsPage | null | undefined
): ConversationId | null => {
  if (view.kind === "conversation") {
    return view.conversationId;
  }
  if (view.kind !== "activity" || !isConversationTab(view.tab)) {
    return null;
  }
  return openConversationId(view.tab, view.conversationId, page?.rows ?? [], {
    members: membersById(page?.members ?? []),
    threaded: threadedConversations(threads),
  });
};

export const neighbourOf = (
  rows: readonly SidebarRow[],
  openId: ConversationId | null,
  step: 1 | -1
): ConversationId | null => {
  const index = rows.findIndex((row) => row.conversation.id === openId);
  return rows[index + step]?.conversation.id ?? null;
};
