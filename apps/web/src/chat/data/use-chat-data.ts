import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { viewConversationId } from "@/chat/activity/unread-groups";
import { useConnectPending } from "@/chat/connect/connect-pending";
import { slackImporter } from "@/chat/connect/slack-importer";
import type { ChatData } from "@/chat/data/chat-data";
import { slot } from "@/chat/data/chat-data";
import {
  activityQuery,
  chatProvidersQuery,
  conversationQuery,
  emojiQuery,
  messagesQuery,
  repliesQuery,
  sidebarQuery,
  threadsQuery,
  workspacesQuery,
} from "@/chat/data/chat-queries";
import { useSettledFailure } from "@/chat/data/query-failure";
import { useOlderMessages } from "@/chat/messages/history/use-older-messages";
import { useThreadImport } from "@/chat/messages/history/use-thread-import";
import {
  activityTabOf,
  type ChatView,
  messageAnchor,
} from "@/chat/view/chat-view";
import { selectConnection } from "@/chat/workspace/workspace-state";
import { isNotFound } from "@/lib/network/api";

const NO_WORKSPACES = [] as const;
const CONNECT_POLL_MS = 1000;

export function useChatData(
  view: ChatView,
  selected: ChatWorkspaceId | undefined
): ChatData {
  const linking = useConnectPending();
  const workspaces = useQuery({
    ...workspacesQuery,
    refetchInterval:
      linking === null ? workspacesQuery.refetchInterval : CONNECT_POLL_MS,
  });
  const navigate = useNavigate();
  const selectedGone =
    selected !== undefined &&
    workspaces.data !== undefined &&
    !workspaces.data.some(({ workspace }) => workspace.id === selected);
  useEffect(() => {
    if (selectedGone) {
      navigate({ to: "/chat", search: {}, replace: true }).catch(
        () => undefined
      );
    }
  }, [selectedGone, navigate]);
  const providers = useQuery(chatProvidersQuery);
  const connections = workspaces.data ?? NO_WORKSPACES;
  const connection = selectConnection(connections, selected);
  const workspaceId = connection?.workspace.id ?? null;
  const sidebar = useQuery(sidebarQuery(workspaceId));
  const conversationId = viewConversationId(view, sidebar.data);
  const threadId = view.kind === "conversation" ? view.threadId : null;
  const tab = activityTabOf(view);
  const messageId = messageAnchor(view);
  const messages = useQuery(
    messagesQuery(workspaceId, conversationId, messageId)
  );
  const importer = slackImporter(connection);
  const older = useOlderMessages(
    workspaceId,
    conversationId,
    messageId,
    importer
  );
  const detail = useQuery(conversationQuery(workspaceId, conversationId));
  const thread = useQuery(repliesQuery(workspaceId, conversationId, threadId));
  const threadImporting = useThreadImport(
    importer,
    messages.data?.conversation.externalId ?? null,
    thread.data,
    thread.refetch
  );
  const activity = useQuery(activityQuery(workspaceId, tab));
  const threads = useQuery(threadsQuery(workspaceId));
  const emoji = useQuery(emojiQuery(workspaceId));
  const messagesFailure = useSettledFailure(
    messages,
    `${workspaceId}:${conversationId}:${messageId ?? ""}`
  );
  const threadFailure = useSettledFailure(
    thread,
    `${workspaceId}:${conversationId}:${threadId}`
  );
  const activityFailure = useSettledFailure(activity, `${workspaceId}:${tab}`);
  const threadsFailure = useSettledFailure(threads, `${workspaceId}`);
  return {
    connection: slot(connection, workspaces.isPending),
    connectable: providers.isPending
      ? null
      : (providers.data?.connectable ?? []),
    sidebar: slot(sidebar.data, sidebar.isPending),
    messages: slot(
      messages.isPlaceholderData ? null : messages.data,
      messages.isPending,
      isNotFound(messages.error),
      messagesFailure
    ),
    older,
    detail: detail.data ?? null,
    linking: linking !== null && connection === null,
    thread: slot(
      thread.data,
      thread.isPending,
      isNotFound(thread.error),
      threadFailure
    ),
    threadImporting,
    activity: slot(activity.data, activity.isPending, false, activityFailure),
    activityCounts: activity.data?.counts ?? null,
    threads: slot(threads.data, threads.isPending, false, threadsFailure),
    emoji: emoji.data ?? [],
    workspaces: connections,
    workspacesFailure:
      workspaces.error === null
        ? null
        : { error: workspaces.error, retry: () => workspaces.refetch() },
  };
}
