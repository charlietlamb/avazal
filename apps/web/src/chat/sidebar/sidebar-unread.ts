import type { SidebarRow } from "@avazal/schema/chat/api/read";
import { isDirect } from "@/chat/directory/chat-directory";

export interface ChatUnread {
  readonly direct: boolean;
  readonly mentions: number;
  readonly muted: boolean;
  readonly unread: number;
}

export const chatUnreadOf = (row: SidebarRow): ChatUnread => ({
  direct: isDirect(row.conversation),
  mentions: row.mentions,
  muted: row.muted,
  unread: row.unread,
});

export const chatAttention = (row: ChatUnread) =>
  row.direct ? Math.max(row.unread, row.mentions) : row.mentions;

export const sidebarAttention = (row: SidebarRow) =>
  chatAttention(chatUnreadOf(row));

export const hasSidebarUnread = (row: SidebarRow) =>
  sidebarAttention(row) > 0 || (!row.muted && row.unread > 0);
