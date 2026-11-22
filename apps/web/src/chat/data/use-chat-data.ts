import { THREADS_PAGE } from "@avazal/schema/chat/api/read";
import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import { usePaneScope } from "@avazal/ui/lib/state/pane-scope";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { viewConversationId } from "@/chat/activity/activity-groups";
import { openThread } from "@/chat/activity/open-thread";
import { useConnectPending } from "@/chat/connect/connect-pending";
import { slackImporter } from "@/chat/connect/slack-importer";
import type { ChatData } from "@/chat/data/chat-data";
import { slot } from "@/chat/data/chat-data";
import {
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
import { type ChatView, messageAnchor } from "@/chat/view/chat-view";
import { selectConnection } from "@/chat/workspace/workspace-state";
import { isNotFound } from "@/lib/network/api";

const NO_WORKSPACES = [] as const;
const CONNECT_POLL_MS = 1000;
const IN_PANE = { refetchOnMount: false } as const;
const WINDOW = {} as const;

export function useChatData(
  view: ChatView,
  selected: ChatWorkspaceId | undefined
): ChatData {
  const linking = useConnectPending();
  const mounted = usePaneScope().inPane ? IN_PANE : WINDOW;
  const workspaces = useQuery({
    ...workspacesQuery,
    ...mounted,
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
  const providers = useQuery({ ...chatProvidersQuery, ...mounted });
  const connections = workspaces.data ?? NO_WORKSPACES;
  const connection = selectConnection(connections, selected);
  const workspaceId = connection?.workspace.id ?? null;
  const sidebar = useQuery({ ...sidebarQuery(workspaceId), ...mounted });
  const [threadLimit, setThreadLimit] = useState(THREADS_PAGE);
  const threads = useQuery({
    ...threadsQuery(workspaceId, threadLimit),
    ...mounted,
  });
  const opened = openThread(view, threads.data);
  const conversationId =
    opened?.conversationId ?? viewConversationId(view, sidebar.data);
  const threadId =
    view.kind === "conversation" ? view.threadId : (opened?.threadId ?? null);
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
  const emoji = useQuery({ ...emojiQuery(workspaceId), ...mounted });
  const messagesFailure = useSettledFailure(
    messages,
    `${workspaceId}:${conversationId}:${messageId ?? ""}`
  );
  const threadFailure = useSettledFailure(
    thread,
    `${workspaceId}:${conversationId}:${threadId}`
  );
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
    threads: slot(threads.data, threads.isPending, false, threadsFailure),
    moreThreads:
      threads.data?.hasMore && !threads.isFetching
        ? () => setThreadLimit(threads.data.threads.length + THREADS_PAGE)
        : null,
    emoji: emoji.data ?? [],
    workspaces: connections,
    workspacesFailure:
      workspaces.error === null
        ? null
        : { error: workspaces.error, retry: () => workspaces.refetch() },
  };
}
