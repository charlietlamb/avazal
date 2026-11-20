import {
  type ActivityTab,
  type MessagePage,
  THREADS_PAGE,
} from "@avazal/schema/chat/api/read";
import type { ScheduledMessage } from "@avazal/schema/chat/api/write";
import type {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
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
} from "@/chat/api/chat-api";
import { chatKeys } from "@/chat/data/chat-keys";
import { withLatest } from "@/chat/messages/message-window";
import { noteWorkspaces } from "@/chat/realtime/workspace-arrivals";
import { isImporting, isSyncing } from "@/chat/workspace/workspace-state";
import { polled, STREAMED } from "@/data/policy";
import { type ErrorMeta, INLINE_ERRORS } from "@/errors/error-policy";
import { seedRefs } from "@/objects/ref-queries";

const SCHEDULED_STALE_MS = 300_000;
const SIDEBAR_CHECK_MS = 300_000;
const SYNC_POLL_MS = 2000;
const IMPORT_POLL_MS = 15_000;
const sortedBySendAt = (list: readonly ScheduledMessage[]) =>
  list.toSorted(
    (left, right) => left.sendAt.getTime() - right.sendAt.getTime()
  );
const MISSING_INLINE: ErrorMeta = { inlineErrors: ["NotFound"] };

export const workspacesQuery = queryOptions({
  queryKey: chatKeys.workspaces,
  queryFn: async ({ client, queryKey, signal }) => {
    const connections = await fetchWorkspaces(signal);
    noteWorkspaces(client.getQueryData(queryKey), connections);
    return connections;
  },
  ...STREAMED,
  refetchInterval: (query) => {
    const connections = query.state.data ?? [];
    if (connections.some(isSyncing)) {
      return SYNC_POLL_MS;
    }
    return connections.some(isImporting) ? IMPORT_POLL_MS : false;
  },
});

export const chatProvidersQuery = queryOptions({
  queryKey: chatKeys.providers,
  queryFn: ({ signal }) => fetchChatProviders(signal),
  ...STREAMED,
});

export const sidebarQuery = (workspaceId: ChatWorkspaceId | null) =>
  queryOptions({
    queryKey: chatKeys.sidebar(workspaceId),
    queryFn: workspaceId
      ? ({ signal }) => fetchSidebar(workspaceId, signal)
      : skipToken,
    ...STREAMED,
    refetchInterval: SIDEBAR_CHECK_MS,
  });

export const latestPage = (
  client: QueryClient,
  queryKey: QueryKey,
  page: MessagePage
) => {
  seedRefs(client, page, page.messages);
  return withLatest(client.getQueryData<MessagePage>(queryKey), page);
};

export const messagesQuery = (
  workspaceId: ChatWorkspaceId | null,
  conversationId: ConversationId | null,
  around?: ExternalId
) =>
  queryOptions({
    queryKey: chatKeys.messages(workspaceId, conversationId, around),
    queryFn: conversationId
      ? async ({ client, queryKey, signal }) => {
          const page = await fetchMessages(
            conversationId,
            around ? { around } : undefined,
            signal
          );
          return latestPage(client, queryKey, page);
        }
      : skipToken,
    ...STREAMED,
    meta: MISSING_INLINE,
  });

export const conversationQuery = (
  workspaceId: ChatWorkspaceId | null,
  conversationId: ConversationId | null
) =>
  queryOptions({
    queryKey: chatKeys.conversation(workspaceId, conversationId),
    queryFn: conversationId
      ? ({ signal }) => fetchConversation(conversationId, signal)
      : skipToken,
    ...STREAMED,
    meta: MISSING_INLINE,
  });

const repliesOptions = (
  workspaceId: ChatWorkspaceId | null,
  conversationId: ConversationId | null,
  rootId: ExternalId | null,
  warm: boolean
) =>
  queryOptions({
    queryKey: chatKeys.replies(workspaceId, conversationId, rootId),
    queryFn:
      conversationId && rootId
        ? async ({ client, signal }) => {
            const page = await fetchReplies(
              conversationId,
              rootId,
              signal,
              warm
            );
            return seedRefs(client, page, [page.root, ...page.replies]);
          }
        : skipToken,
    ...STREAMED,
    meta: MISSING_INLINE,
  });

export const repliesQuery = (
  workspaceId: ChatWorkspaceId | null,
  conversationId: ConversationId | null,
  rootId: ExternalId | null
) => repliesOptions(workspaceId, conversationId, rootId, false);

/* Background warming reads what is stored without asking the server to fetch missing replies from the provider, so it never spends the provider's rate budget ahead of a thread the user opens. */
export const warmRepliesQuery = (
  workspaceId: ChatWorkspaceId | null,
  conversationId: ConversationId | null,
  rootId: ExternalId | null
) => repliesOptions(workspaceId, conversationId, rootId, true);

export const activityQuery = (
  workspaceId: ChatWorkspaceId | null,
  tab: ActivityTab
) =>
  queryOptions({
    queryKey: chatKeys.activity(workspaceId, tab),
    queryFn: workspaceId
      ? ({ signal }) => fetchActivity(workspaceId, tab, signal)
      : skipToken,
    ...STREAMED,
    placeholderData: keepPreviousData,
  });

export const threadsQuery = (
  workspaceId: ChatWorkspaceId | null,
  limit = THREADS_PAGE
) =>
  queryOptions({
    queryKey: chatKeys.threads(workspaceId, limit),
    queryFn: workspaceId
      ? ({ signal }) => fetchThreads(workspaceId, limit, signal)
      : skipToken,
    ...STREAMED,
    placeholderData: keepPreviousData,
  });

export const emojiQuery = (workspaceId: ChatWorkspaceId | null) =>
  queryOptions({
    queryKey: chatKeys.emoji(workspaceId),
    queryFn: workspaceId
      ? ({ signal }) => fetchEmoji(workspaceId, signal)
      : skipToken,
    ...STREAMED,
  });

export const scheduledQuery = (
  workspaceId: ChatWorkspaceId | null,
  list: (workspaceId: ChatWorkspaceId) => Promise<readonly ScheduledMessage[]>
) =>
  queryOptions({
    queryKey: chatKeys.scheduled(workspaceId),
    queryFn: workspaceId ? () => list(workspaceId) : skipToken,
    select: sortedBySendAt,
    ...polled(SCHEDULED_STALE_MS),
    meta: INLINE_ERRORS,
  });

export const refreshWorkspace = (
  queryClient: QueryClient,
  workspaceId: ChatWorkspaceId
) =>
  queryClient.invalidateQueries({ queryKey: chatKeys.workspace(workspaceId) });

export const refreshChat = (queryClient: QueryClient) =>
  queryClient.invalidateQueries({ queryKey: chatKeys.all });
