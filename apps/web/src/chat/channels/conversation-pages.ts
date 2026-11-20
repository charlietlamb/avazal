import {
  type MessagePage,
  PAGES_BATCH,
  type SidebarPage,
  type SidebarRow,
} from "@avazal/schema/chat/api/read";
import type { ChatWorkspaceId, ConversationId } from "@avazal/schema/chat/ids";
import { hashKey, type QueryClient } from "@tanstack/react-query";
import { Array as Arr } from "effect";
import { fetchPages } from "@/chat/api/chat-api";
import { conversationOfKey } from "@/chat/data/chat-keys";
import {
  latestPage,
  messagesQuery,
  sidebarQuery,
} from "@/chat/data/chat-queries";

const PAGES_KEPT = 200;

const latestAt = ({ conversation }: SidebarRow) =>
  conversation.latestMessageAt?.getTime() ?? 0;

export const likeliestFirst = (sidebar: SidebarPage) =>
  sidebar.rows
    .filter((row) => !(row.closed || row.conversation.archived))
    .toSorted(
      (left, right) =>
        right.mentions - left.mentions ||
        Number(right.unread > 0) - Number(left.unread > 0) ||
        latestAt(right) - latestAt(left)
    );

const newestAt = (page: MessagePage) =>
  page.messages.at(-1)?.sentAt.getTime() ?? 0;

export const pagesToLoad = (
  sidebar: SidebarPage,
  cached: (conversationId: ConversationId) => MessagePage | undefined
): readonly ConversationId[] =>
  likeliestFirst(sidebar)
    .slice(0, PAGES_KEPT)
    .filter((row) => {
      const page = cached(row.conversation.id);
      return page === undefined || newestAt(page) < latestAt(row);
    })
    .map(({ conversation }) => conversation.id);

const forgetOutside = (
  queryClient: QueryClient,
  workspaceId: ChatWorkspaceId,
  sidebar: SidebarPage
) => {
  const listed = new Set(
    sidebar.rows.map(({ conversation }) => conversation.id)
  );
  queryClient.removeQueries({
    predicate: (query) => {
      const conversationId = conversationOfKey(workspaceId, query.queryKey);
      return (
        conversationId !== null &&
        !listed.has(conversationId) &&
        query.getObserversCount() === 0
      );
    },
  });
};

export const syncPages = async (
  queryClient: QueryClient,
  workspaceId: ChatWorkspaceId,
  sidebar: SidebarPage
) => {
  forgetOutside(queryClient, workspaceId, sidebar);
  const optionsOf = (conversationId: ConversationId) =>
    messagesQuery(workspaceId, conversationId);
  const wanted = pagesToLoad(sidebar, (conversationId) =>
    queryClient.getQueryData(optionsOf(conversationId).queryKey)
  );
  for (const batch of Arr.chunksOf(wanted, PAGES_BATCH)) {
    for (const page of await fetchPages(workspaceId, batch)) {
      const { queryKey, gcTime } = optionsOf(page.conversation.id);
      queryClient.getQueryCache().build(queryClient, { queryKey, gcTime });
      queryClient.setQueryData(
        queryKey,
        latestPage(queryClient, queryKey, page)
      );
    }
  }
};

export const keepPagesSynced = (
  queryClient: QueryClient,
  workspaceId: ChatWorkspaceId
) => {
  const { queryKey } = sidebarQuery(workspaceId);
  const sidebarHash = hashKey(queryKey);
  const { promise: firstSync, resolve: synced } = Promise.withResolvers<void>();
  let running = false;
  let again = false;
  const run = async () => {
    if (running) {
      again = true;
      return;
    }
    running = true;
    do {
      again = false;
      const sidebar = queryClient.getQueryData(queryKey);
      if (sidebar !== undefined) {
        await syncPages(queryClient, workspaceId, sidebar).catch(
          () => undefined
        );
        synced();
      }
    } while (again);
    running = false;
  };
  queryClient.getQueryCache().subscribe((event) => {
    if (
      event.type === "updated" &&
      event.action.type === "success" &&
      event.query.queryHash === sidebarHash
    ) {
      run();
    }
  });
  run();
  return firstSync;
};
