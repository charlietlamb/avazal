import type { SidebarPage, SidebarRow } from "@avazal/schema/chat-api";
import type { InboxPage } from "@avazal/schema/mail";
import type { QueryClient, QueryKey } from "@tanstack/react-query";
import { isDirect } from "@/chat/chat-directory";
import { isSidebarKey } from "@/chat/chat-keys";
import { INBOX_KEY } from "@/mail/mail-queries";

export interface BadgeParts {
  readonly chat: number | null;
  readonly mail: number | null;
}

export const NO_BADGE_PARTS: BadgeParts = { chat: null, mail: null };

const rowAttention = (row: SidebarRow) => {
  if (row.muted) {
    return 0;
  }
  return isDirect(row.conversation)
    ? Math.max(row.unread, row.mentions)
    : row.mentions;
};

const chatAttention = (rows: readonly SidebarRow[]) =>
  rows.reduce((total, row) => total + rowAttention(row), 0);

const latestNeedsReply = (queryClient: QueryClient) => {
  const latest = queryClient
    .getQueryCache()
    .findAll({ queryKey: INBOX_KEY })
    .filter((query) => query.state.data !== undefined)
    .sort((a, b) => b.state.dataUpdatedAt - a.state.dataUpdatedAt)[0];
  const page = latest?.state.data as InboxPage | undefined;
  return page?.counts.needs_reply ?? null;
};

const sidebarAttention = (queryClient: QueryClient) => {
  const pages = queryClient
    .getQueriesData<SidebarPage>({
      predicate: (query) => isSidebarKey(query.queryKey),
    })
    .flatMap(([, page]) => (page === undefined ? [] : [page]));
  return pages.length === 0
    ? null
    : pages.reduce((total, page) => total + chatAttention(page.rows), 0);
};

export const affectsBadge = (queryKey: QueryKey) =>
  isSidebarKey(queryKey) ||
  (queryKey[0] === INBOX_KEY[0] && queryKey[1] === INBOX_KEY[1]);

export const readBadgeParts = (
  queryClient: QueryClient,
  known: BadgeParts
): BadgeParts => ({
  chat: sidebarAttention(queryClient) ?? known.chat,
  mail: latestNeedsReply(queryClient) ?? known.mail,
});

export const badgeTotal = (parts: BadgeParts) =>
  (parts.chat ?? 0) + (parts.mail ?? 0);
