import type { Member } from "@avazal/schema/chat";
import type {
  ActivityTab,
  MessagePage,
  ScheduledMessage,
} from "@avazal/schema/chat-api";
import type {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat-ids";
import {
  keepPreviousData,
  type QueryClient,
  type QueryKey,
  queryOptions,
  skipToken,
} from "@tanstack/react-query";
import {
  fetchActivity,
  fetchChatProviders,
  fetchConversation,
  fetchEmoji,
  fetchMessages,
  fetchReplies,
  fetchSidebar,
  fetchThreads,
  fetchWorkspaces,
} from "@/chat/chat-api";
import { withLatest } from "@/chat/message-window";
import { isImporting, isSyncing } from "@/chat/workspace-state";
import type { ErrorMeta } from "@/errors/error-policy";
import { seedRefs } from "@/objects/ref-queries";

const CHAT_KEY = ["chat"] as const;
const CHAT_STALE_MS = 30_000;
const SYNC_POLL_MS = 2000;
const IMPORT_POLL_MS = 15_000;
const MISSING_INLINE: ErrorMeta = { inlineErrors: ["NotFound"] };

export const workspacesQuery = queryOptions({
  queryKey: [...CHAT_KEY, "workspaces"],
  queryFn: ({ signal }) => fetchWorkspaces(signal),
  staleTime: CHAT_STALE_MS,
  refetchInterval: (query) => {
    const connections = query.state.data ?? [];
    if (connections.some(isSyncing)) {
      return SYNC_POLL_MS;
    }
    return connections.some(isImporting) ? IMPORT_POLL_MS : false;
  },
});

export const chatProvidersQuery = queryOptions({
  queryKey: [...CHAT_KEY, "providers"],
  queryFn: ({ signal }) => fetchChatProviders(signal),
  staleTime: Number.POSITIVE_INFINITY,
});

export const workspaceKey = (workspaceId: ChatWorkspaceId | null) =>
  [...CHAT_KEY, workspaceId] as const;

export const isWorkspaceScopedKey = (queryKey: QueryKey) =>
  queryKey[0] === CHAT_KEY[0] && queryKey.length > 2;

const SIDEBAR = "sidebar";

export const isSidebarKey = (queryKey: QueryKey) =>
  queryKey[0] === CHAT_KEY[0] && queryKey[2] === SIDEBAR;

export const sidebarQuery = (workspaceId: ChatWorkspaceId | null) =>
  queryOptions({
    queryKey: [...workspaceKey(workspaceId), SIDEBAR],
    queryFn: workspaceId
      ? ({ signal }) => fetchSidebar(workspaceId, signal)
      : skipToken,
    staleTime: CHAT_STALE_MS,
  });

export const messagesQuery = (
  workspaceId: ChatWorkspaceId | null,
  conversationId: ConversationId | null,
  around?: ExternalId
) =>
  queryOptions({
    queryKey: [
      ...workspaceKey(workspaceId),
      "messages",
      conversationId,
      ...(around ? [around] : []),
    ],
    queryFn: conversationId
      ? async ({ client, queryKey, signal }) => {
          const page = await fetchMessages(
            conversationId,
            around ? { around } : undefined,
            signal
          );
          seedRefs(client, page, page.messages);
          return withLatest(client.getQueryData<MessagePage>(queryKey), page);
        }
      : skipToken,
    staleTime: CHAT_STALE_MS,
    meta: MISSING_INLINE,
  });

export const conversationQuery = (
  workspaceId: ChatWorkspaceId | null,
  conversationId: ConversationId | null
) =>
  queryOptions({
    queryKey: [...workspaceKey(workspaceId), "conversation", conversationId],
    queryFn: conversationId
      ? ({ signal }) => fetchConversation(conversationId, signal)
      : skipToken,
    staleTime: CHAT_STALE_MS,
    meta: MISSING_INLINE,
  });

export const repliesQuery = (
  workspaceId: ChatWorkspaceId | null,
  conversationId: ConversationId | null,
  rootId: ExternalId | null
) =>
  queryOptions({
    queryKey: [...workspaceKey(workspaceId), "replies", conversationId, rootId],
    queryFn:
      conversationId && rootId
        ? async ({ client, signal }) => {
            const page = await fetchReplies(conversationId, rootId, signal);
            return seedRefs(client, page, [page.root, ...page.replies]);
          }
        : skipToken,
    staleTime: CHAT_STALE_MS,
    meta: MISSING_INLINE,
  });

export const activityQuery = (
  workspaceId: ChatWorkspaceId | null,
  tab: ActivityTab
) =>
  queryOptions({
    queryKey: [...workspaceKey(workspaceId), "activity", tab],
    queryFn: workspaceId
      ? ({ signal }) => fetchActivity(workspaceId, tab, signal)
      : skipToken,
    staleTime: CHAT_STALE_MS,
    placeholderData: keepPreviousData,
  });

export const threadsQuery = (workspaceId: ChatWorkspaceId | null) =>
  queryOptions({
    queryKey: [...workspaceKey(workspaceId), "threads"],
    queryFn: workspaceId
      ? ({ signal }) => fetchThreads(workspaceId, signal)
      : skipToken,
    staleTime: CHAT_STALE_MS,
  });

export const emojiQuery = (workspaceId: ChatWorkspaceId | null) =>
  queryOptions({
    queryKey: [...workspaceKey(workspaceId), "emoji"],
    queryFn: workspaceId
      ? ({ signal }) => fetchEmoji(workspaceId, signal)
      : skipToken,
    staleTime: 10 * CHAT_STALE_MS,
  });

export const memberSearchQuery = (
  workspaceId: ChatWorkspaceId | null,
  query: string,
  search: (
    workspaceId: ChatWorkspaceId,
    query: string
  ) => Promise<readonly Member[]>
) =>
  queryOptions({
    queryKey: [...workspaceKey(workspaceId), "members", query],
    queryFn: workspaceId ? () => search(workspaceId, query) : skipToken,
    staleTime: CHAT_STALE_MS,
    placeholderData: keepPreviousData,
  });

export const scheduledQuery = (
  workspaceId: ChatWorkspaceId | null,
  list: (workspaceId: ChatWorkspaceId) => Promise<readonly ScheduledMessage[]>
) =>
  queryOptions({
    queryKey: [...workspaceKey(workspaceId), "scheduled"],
    queryFn: workspaceId ? () => list(workspaceId) : skipToken,
    staleTime: CHAT_STALE_MS,
  });

export const refreshWorkspace = (
  queryClient: QueryClient,
  workspaceId: ChatWorkspaceId
) => queryClient.invalidateQueries({ queryKey: workspaceKey(workspaceId) });

export const refreshChat = (queryClient: QueryClient) =>
  queryClient.invalidateQueries({ queryKey: CHAT_KEY });
