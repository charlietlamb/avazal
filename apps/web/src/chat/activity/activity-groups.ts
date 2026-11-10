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

const kindOf = (row: SidebarRow, members: Members): ActivityGroupKind => {
  if (isApp(row, members)) {
    return "apps";
  }
  if (row.mentions > 0 || isDirect(row.conversation)) {
    return "direct";
  }
  return row.muted ? "muted" : "channels";
};

export const isUnreadRow = (row: SidebarRow) =>
  row.mentions > 0 || (row.unread > 0 && !(row.muted || row.closed));

const isListed = (row: SidebarRow) =>
  !(row.conversation.archived || (isDirect(row.conversation) && row.closed));

// Each tab is a filter over the same conversation list.
const FILTERS: Record<
  ShownActivityTab,
  (row: SidebarRow, scope: ActivityScope) => boolean
> = {
  unread: (row) => isUnreadRow(row) || (row.unread > 0 && row.muted),
  mentions: (row) => row.mentions > 0,
  dms: (row, { members }) =>
    isDirect(row.conversation) &&
    !isApp(row, members) &&
    row.unread > 0 &&
    !row.closed,
  threads: (row, { threaded }) => threaded.has(row.conversation.id),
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
  tab: ShownActivityTab,
  rows: readonly SidebarRow[],
  scope: ActivityScope
): number | null => {
  if (tab === "all") {
    return null;
  }
  const counted = tab === "unread" ? isUnreadRow : FILTERS[tab];
  return rows.filter((row) => counted(row, scope)).length;
};

const newestFirst = (left: SidebarRow, right: SidebarRow) =>
  (right.conversation.latestMessageAt?.getTime() ?? 0) -
  (left.conversation.latestMessageAt?.getTime() ?? 0);

// The open conversation stays listed after it is read so the list doesn't jump.
export const activityGroups = (
  tab: ShownActivityTab,
  rows: readonly SidebarRow[],
  scope: ActivityScope,
  openId: ConversationId | null
): readonly ActivityGroup[] => {
  const listed = rows
    .filter((row) => FILTERS[tab](row, scope) || row.conversation.id === openId)
    .toSorted(newestFirst);
  return ORDER.flatMap((kind) => {
    const grouped = listed.filter((row) => kindOf(row, scope.members) === kind);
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
  tab: ShownActivityTab,
  requested: ConversationId | undefined,
  rows: readonly SidebarRow[],
  scope: ActivityScope
): ConversationId | null =>
  requested ??
  shownRows(activityGroups(tab, rows, scope, null), FOLDED_BY_DEFAULT)[0]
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
  if (view.kind !== "activity") {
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
