import type { ChatWorkspaceId } from "@avazal/schema/chat-ids";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import type { ChatData } from "@/chat/chat-data";
import { slot } from "@/chat/chat-data";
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
} from "@/chat/chat-queries";
import {
  type ChatView,
  messageAnchor,
  type ShownActivityTab,
} from "@/chat/chat-view";
import { clearConnectPending, useConnectPending } from "@/chat/connect-pending";
import { queryFailure } from "@/chat/query-failure";
import { slackImporter } from "@/chat/slack-importer";
import { signInToSlack } from "@/chat/slack-sign-in";
import { useOlderMessages } from "@/chat/use-older-messages";
import { useThreadImport } from "@/chat/use-thread-import";
import { selectConnection } from "@/chat/workspace-state";
import { desktop } from "@/lib/desktop";
import { MailRequestError } from "@/mail/mail-api";
import { forgetUnavailableWorkspaceTabs } from "@/tabs/tab-store";

const NOT_FOUND = 404;

const isMissing = (error: unknown) =>
  error instanceof MailRequestError && error.status === NOT_FOUND;

const countOf = (data: { readonly items: readonly unknown[] } | undefined) =>
  data === undefined ? null : data.items.length;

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
  const seenIds = useRef<ReadonlySet<ChatWorkspaceId> | null>(null);
  useEffect(() => {
    if (workspaces.data === undefined) {
      return;
    }
    const seen = seenIds.current;
    seenIds.current = new Set(
      workspaces.data.map(({ workspace }) => workspace.id)
    );
    const added =
      seen === null
        ? []
        : workspaces.data.filter(({ workspace }) => !seen.has(workspace.id));
    if (added.length === 0) {
      return;
    }
    clearConnectPending();
    desktop?.invoke("refreshSlackImport", null).catch(() => undefined);
    if (linking === null) {
      return;
    }
    for (const connection of added) {
      signInToSlack(connection).catch(() => undefined);
    }
  }, [workspaces.data, linking]);
  const navigate = useNavigate();
  useEffect(() => {
    if (workspaces.data === undefined) {
      return;
    }
    const ids = new Set(workspaces.data.map(({ workspace }) => workspace.id));
    forgetUnavailableWorkspaceTabs(ids);
    if (selected !== undefined && !ids.has(selected)) {
      navigate({ to: "/chat", search: {}, replace: true }).catch(
        () => undefined
      );
    }
  }, [workspaces.data, selected, navigate]);
  const providers = useQuery(chatProvidersQuery);
  const connections = workspaces.data ?? NO_WORKSPACES;
  const connection = selectConnection(connections, selected);
  const workspaceId = connection?.workspace.id ?? null;
  const conversationId =
    view.kind === "conversation" ? view.conversationId : null;
  const threadId = view.kind === "conversation" ? view.threadId : null;
  const tab: ShownActivityTab = view.kind === "activity" ? view.tab : "all";
  const sidebar = useQuery(sidebarQuery(workspaceId));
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
  const all = useQuery(activityQuery(workspaceId, "all"));
  const dms = useQuery(activityQuery(workspaceId, "dms"));
  const mentions = useQuery(activityQuery(workspaceId, "mentions"));
  const threadReplies = useQuery(activityQuery(workspaceId, "threads"));
  const threads = useQuery(threadsQuery(workspaceId));
  const emoji = useQuery(emojiQuery(workspaceId));
  return {
    connection: slot(connection, workspaces.isPending),
    connectable: providers.isPending
      ? null
      : (providers.data?.connectable ?? []),
    sidebar: slot(sidebar.data, sidebar.isPending),
    messages: slot(
      messages.isPlaceholderData ? null : messages.data,
      messages.isPending,
      isMissing(messages.error),
      queryFailure(messages)
    ),
    older,
    detail: detail.data ?? null,
    linking: linking !== null && connection === null,
    thread: slot(
      thread.data,
      thread.isPending,
      isMissing(thread.error),
      queryFailure(thread)
    ),
    threadImporting,
    activity: slot(
      activity.data,
      activity.isPending,
      false,
      queryFailure(activity)
    ),
    activityCounts: {
      all: countOf(all.data),
      dms: countOf(dms.data),
      mentions: countOf(mentions.data),
      threads: countOf(threadReplies.data),
    },
    threads: slot(
      threads.data,
      threads.isPending,
      false,
      queryFailure(threads)
    ),
    emoji: emoji.data ?? [],
    workspaces: connections,
    workspacesFailure:
      workspaces.error === null
        ? null
        : { error: workspaces.error, retry: () => workspaces.refetch() },
  };
}
