import type {
  SidebarPage,
  SidebarRow,
  SidebarThreads,
} from "@avazal/schema/chat/api/read";
import {
  type ChatUnread,
  chatAttention,
  sidebarAttention,
} from "@/chat/sidebar/sidebar-unread";
import type { RailAttention } from "@/components/shell/rail/rail-spaces";

export type TabIndicator =
  | { readonly kind: "count"; readonly count: number }
  | { readonly kind: "dot" };

const DOT: TabIndicator = { kind: "dot" };

export const countIndicator = (count: number): TabIndicator | null =>
  count > 0 ? { kind: "count", count } : null;

export const unreadIndicator = (unread: boolean): TabIndicator | null =>
  unread ? DOT : null;

export const rowsAttention = (rows: readonly SidebarRow[]) =>
  rows.reduce(
    (total, row) =>
      row.conversation.archived ? total : total + sidebarAttention(row),
    0
  );

const activityAttention = (
  rows: readonly SidebarRow[],
  threads: SidebarThreads
) => rowsAttention(rows) + threads.mentions + threads.unread;

type BadgePage = Pick<SidebarPage, "rows" | "threads">;

const pageAttention = (page: BadgePage) =>
  activityAttention(page.rows, page.threads);

const pageChatter = (page: BadgePage) =>
  page.rows.some(
    (row) => !(row.conversation.archived || row.muted) && row.unread > 0
  );

export const chatRailAttention = (
  pages: readonly BadgePage[]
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
