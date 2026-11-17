import type { SidebarPage } from "@avazal/schema/chat/api/read";
import {
  partialMatchKey,
  type QueryClient,
  type QueryKey,
} from "@tanstack/react-query";
import { isSidebarKey } from "@/chat/data/chat-keys";
import { INBOX_KEY, inboxQueries } from "@/mail/data/mail-queries";
import { inboxNeedsReply } from "@/mail/inbox/inbox-needs-reply";
import { chatRailAttention } from "@/tabs/bar/tab-indicator";

export interface BadgeParts {
  readonly chat: number | null;
  readonly mail: number | null;
}

export const NO_BADGE_PARTS: BadgeParts = { chat: null, mail: null };

const latestNeedsReply = (queryClient: QueryClient) => {
  const latest = inboxQueries(queryClient.getQueryCache())
    .filter((query) => query.state.data !== undefined)
    .sort((a, b) => b.state.dataUpdatedAt - a.state.dataUpdatedAt)[0];
  return latest === undefined ? null : inboxNeedsReply(latest.state.data);
};

const sidebarAttention = (queryClient: QueryClient) => {
  const pages = queryClient
    .getQueriesData<SidebarPage>({
      predicate: (query) => isSidebarKey(query.queryKey),
    })
    .flatMap(([, page]) => (page === undefined ? [] : [page]));
  return pages.length === 0 ? null : chatRailAttention(pages).count;
};

export const affectsBadge = (queryKey: QueryKey) =>
  isSidebarKey(queryKey) || partialMatchKey(queryKey, INBOX_KEY);

export const readBadgeParts = (
  queryClient: QueryClient,
  known: BadgeParts
): BadgeParts => ({
  chat: sidebarAttention(queryClient) ?? known.chat,
  mail: latestNeedsReply(queryClient) ?? known.mail,
});

export const badgeTotal = (parts: BadgeParts) =>
  (parts.chat ?? 0) + (parts.mail ?? 0);
