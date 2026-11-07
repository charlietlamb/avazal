import type { SidebarRow } from "@avazal/schema/chat/api/read";
import { isDirect } from "@/chat/directory/chat-directory";

export type TabIndicator =
  | { readonly kind: "count"; readonly count: number }
  | { readonly kind: "dot" };

export interface ChatUnread {
  readonly direct: boolean;
  readonly mentions: number;
  readonly muted: boolean;
  readonly unread: number;
}

const DOT: TabIndicator = { kind: "dot" };

export const countIndicator = (count: number): TabIndicator | null =>
  count > 0 ? { kind: "count", count } : null;

export const unreadIndicator = (unread: boolean): TabIndicator | null =>
  unread ? DOT : null;

export const chatUnreadOf = (row: SidebarRow): ChatUnread => ({
  direct: isDirect(row.conversation),
  mentions: row.mentions,
  muted: row.muted,
  unread: row.unread,
});

export const chatAttention = (row: ChatUnread) => {
  if (row.muted) {
    return 0;
  }
  return row.direct ? Math.max(row.unread, row.mentions) : row.mentions;
};

export const chatIndicator = (
  row: ChatUnread | undefined
): TabIndicator | null =>
  row === undefined
    ? null
    : (countIndicator(chatAttention(row)) ??
      unreadIndicator(!row.muted && row.unread > 0));
