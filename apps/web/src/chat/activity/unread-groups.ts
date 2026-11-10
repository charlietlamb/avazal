import type { SidebarPage, SidebarRow } from "@avazal/schema/chat/api/read";
import type { ConversationId } from "@avazal/schema/chat/ids";
import {
  isDirect,
  type Members,
  membersById,
} from "@/chat/directory/chat-directory";
import type { ChatView } from "@/chat/view/chat-view";

export type UnreadGroupKind = "direct" | "channels" | "apps" | "muted";

export interface UnreadGroup {
  readonly kind: UnreadGroupKind;
  readonly rows: readonly SidebarRow[];
}

export const UNREAD_GROUP_LABEL: Record<UnreadGroupKind, string> = {
  direct: "Mentions & DMs",
  channels: "Unread channels",
  apps: "Apps",
  muted: "Muted",
};

const ORDER: readonly UnreadGroupKind[] = [
  "direct",
  "channels",
  "apps",
  "muted",
];

export const isUnreadRow = (row: SidebarRow) =>
  row.mentions > 0 || (row.unread > 0 && !(row.muted || row.closed));

const kindOf = (row: SidebarRow, members: Members): UnreadGroupKind => {
  const { conversation } = row;
  if (conversation.dmMemberId !== null) {
    const kind = members.get(conversation.dmMemberId)?.kind;
    return kind === undefined || kind === "person" ? "direct" : "apps";
  }
  if (row.mentions > 0 || isDirect(conversation)) {
    return "direct";
  }
  return row.muted ? "muted" : "channels";
};

const newestFirst = (left: SidebarRow, right: SidebarRow) =>
  (right.conversation.latestMessageAt?.getTime() ?? 0) -
  (left.conversation.latestMessageAt?.getTime() ?? 0);

// The open conversation stays listed after it is read so the list doesn't jump.
export const unreadGroups = (
  rows: readonly SidebarRow[],
  members: Members,
  openId: ConversationId | null
): readonly UnreadGroup[] => {
  const listed = rows
    .filter(
      (row) =>
        isUnreadRow(row) ||
        (row.unread > 0 && row.muted) ||
        row.conversation.id === openId
    )
    .toSorted(newestFirst);
  return ORDER.flatMap((kind) => {
    const grouped = listed.filter((row) => kindOf(row, members) === kind);
    return grouped.length === 0 ? [] : [{ kind, rows: grouped }];
  });
};

export const unreadCount = (rows: readonly SidebarRow[]) =>
  rows.filter(isUnreadRow).length;

// Muted starts folded, so it only opens when picked explicitly.
export const FOLDED_BY_DEFAULT: ReadonlySet<UnreadGroupKind> = new Set([
  "muted",
]);

export const shownRows = (
  groups: readonly UnreadGroup[],
  folded: ReadonlySet<UnreadGroupKind>
): readonly SidebarRow[] =>
  groups.flatMap((group) => (folded.has(group.kind) ? [] : group.rows));

export const openConversationId = (
  requested: ConversationId | undefined,
  rows: readonly SidebarRow[],
  members: Members
): ConversationId | null =>
  requested ??
  shownRows(unreadGroups(rows, members, null), FOLDED_BY_DEFAULT)[0]
    ?.conversation.id ??
  null;

export const viewConversationId = (
  view: ChatView,
  page: Pick<SidebarPage, "members" | "rows"> | null | undefined
): ConversationId | null => {
  if (view.kind === "conversation") {
    return view.conversationId;
  }
  if (view.kind !== "activity" || view.tab !== "unread") {
    return null;
  }
  return openConversationId(
    view.conversationId,
    page?.rows ?? [],
    membersById(page?.members ?? [])
  );
};

export const neighbourOf = (
  rows: readonly SidebarRow[],
  openId: ConversationId | null,
  step: 1 | -1
): ConversationId | null => {
  const index = rows.findIndex((row) => row.conversation.id === openId);
  return rows[index + step]?.conversation.id ?? null;
};
