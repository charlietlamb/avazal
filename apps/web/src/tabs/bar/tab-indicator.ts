import type {
  SidebarPage,
  SidebarRow,
  SidebarThreads,
} from "@avazal/schema/chat/api/read";
import { isDirect } from "@/chat/directory/chat-directory";
import type { RailAttention } from "@/components/shell/rail/rail-spaces";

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
  if (!row.direct) {
    return row.mentions;
  }
  return row.muted ? 0 : Math.max(row.unread, row.mentions);
};

export const rowsAttention = (rows: readonly SidebarRow[]) =>
  rows.reduce((total, row) => total + chatAttention(chatUnreadOf(row)), 0);

export const activityAttention = (
  rows: readonly SidebarRow[],
  threads: SidebarThreads
) => rowsAttention(rows) + threads.mentions + threads.unread;

const pageAttention = (page: SidebarPage) =>
  activityAttention(page.rows, page.threads);

const pageChatter = (page: SidebarPage) =>
  page.rows.some((row) => !row.muted && row.unread > 0);

export const chatRailAttention = (
  pages: readonly SidebarPage[]
): RailAttention => {
  const count = pages.reduce((total, page) => total + pageAttention(page), 0);
  return { count, unread: count > 0 || pages.some(pageChatter) };
};

export const chatIndicator = (
  row: ChatUnread | undefined
): TabIndicator | null =>
  row === undefined
    ? null
    : (countIndicator(chatAttention(row)) ??
      unreadIndicator(!row.muted && row.unread > 0));
