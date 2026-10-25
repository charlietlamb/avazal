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
import { isSyncing } from "@/chat/workspace-state";
import type { ErrorMeta } from "@/errors/error-policy";

const CHAT_KEY = ["chat"] as const;
const CHAT_STALE_MS = 30_000;
const SYNC_POLL_MS = 2000;
const MISSING_INLINE: ErrorMeta = { inlineErrors: ["NotFound"] };

export const workspacesQuery = queryOptions({
  queryKey: [...CHAT_KEY, "workspaces"],
  queryFn: fetchWorkspaces,
  staleTime: CHAT_STALE_MS,
  refetchInterval: (query) =>
    query.state.data?.some(isSyncing) ? SYNC_POLL_MS : false,
});

export const chatProvidersQuery = queryOptions({
  queryKey: [...CHAT_KEY, "providers"],
  queryFn: fetchChatProviders,
  staleTime: Number.POSITIVE_INFINITY,
});

export const workspaceKey = (workspaceId: ChatWorkspaceId | null) =>
  [...CHAT_KEY, workspaceId] as const;

const SIDEBAR = "sidebar";

export const isSidebarKey = (queryKey: QueryKey) =>
  queryKey[0] === CHAT_KEY[0] && queryKey[2] === SIDEBAR;

export const sidebarQuery = (workspaceId: ChatWorkspaceId | null) =>
  queryOptions({
    queryKey: [...workspaceKey(workspaceId), SIDEBAR],
    queryFn: workspaceId ? () => fetchSidebar(workspaceId) : skipToken,
    staleTime: CHAT_STALE_MS,
  });

export const messagesQuery = (
  workspaceId: ChatWorkspaceId | null,
  conversationId: ConversationId | null
) =>
  queryOptions({
    queryKey: [...workspaceKey(workspaceId), "messages", conversationId],
    queryFn: conversationId
      ? async ({ client, queryKey }) =>
          withLatest(
            client.getQueryData<MessagePage>(queryKey),
            await fetchMessages(conversationId)
          )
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
      ? () => fetchConversation(conversationId)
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
        ? () => fetchReplies(conversationId, rootId)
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
    queryFn: workspaceId ? () => fetchActivity(workspaceId, tab) : skipToken,
    staleTime: CHAT_STALE_MS,
    placeholderData: keepPreviousData,
  });

export const threadsQuery = (workspaceId: ChatWorkspaceId | null) =>
  queryOptions({
    queryKey: [...workspaceKey(workspaceId), "threads"],
    queryFn: workspaceId ? () => fetchThreads(workspaceId) : skipToken,
    staleTime: CHAT_STALE_MS,
  });

export const emojiQuery = (workspaceId: ChatWorkspaceId | null) =>
  queryOptions({
    queryKey: [...workspaceKey(workspaceId), "emoji"],
    queryFn: workspaceId ? () => fetchEmoji(workspaceId) : skipToken,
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
