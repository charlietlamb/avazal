import { ChatEmoji } from "@avazal/schema/chat";
import { ChatEventPage } from "@avazal/schema/chat-events-api";
import type {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat-ids";
import {
  ActivityPage,
  type ActivityTab,
  ConversationDetail,
  MessagePage,
  SidebarPage,
  type SidebarScope,
  ThreadPage,
  ThreadsPage,
} from "@avazal/schema/chat-read-api";
import {
  ChatProviders,
  WorkspaceConnection,
} from "@avazal/schema/chat-workspaces-api";
import { Schema } from "effect";
import { conversationPath, messagePath, workspacePath } from "@/chat/chat-http";
import { requestJson } from "@/lib/api";

export const fetchWorkspaces = async (signal?: AbortSignal) =>
  requestJson(Schema.Array(WorkspaceConnection), "/v1/chat/workspaces", {
    signal,
  });

export const fetchChatProviders = async (signal?: AbortSignal) =>
  requestJson(ChatProviders, "/v1/chat/providers", { signal });

export const fetchSidebar = async (
  workspaceId: ChatWorkspaceId,
  signal?: AbortSignal,
  scope: SidebarScope = "imported"
) =>
  requestJson(
    SidebarPage,
    `/v1/chat/sidebar?${new URLSearchParams({ workspaceId, scope })}`,
    { signal }
  );

export const fetchConversation = async (
  conversationId: ConversationId,
  signal?: AbortSignal
) =>
  requestJson(ConversationDetail, conversationPath(conversationId), { signal });

interface OlderCursor {
  readonly before: ExternalId;
  readonly limit: number;
}

type MessagesWindow = OlderCursor | { readonly around: ExternalId };

const messagesQueryString = (older: MessagesWindow | undefined) => {
  if (older === undefined) {
    return "";
  }
  const params: Record<string, string> =
    "around" in older
      ? { around: older.around }
      : { before: older.before, limit: String(older.limit) };
  return `?${new URLSearchParams(params)}`;
};

export const fetchMessages = async (
  conversationId: ConversationId,
  older?: MessagesWindow,
  signal?: AbortSignal
) =>
  requestJson(
    MessagePage,
    `${conversationPath(conversationId)}/messages${messagesQueryString(older)}`,
    { signal }
  );

export const fetchReplies = async (
  conversationId: ConversationId,
  rootId: ExternalId,
  signal?: AbortSignal
) =>
  requestJson(ThreadPage, `${messagePath(conversationId, rootId)}/replies`, {
    signal,
  });

export const fetchActivity = async (
  workspaceId: ChatWorkspaceId,
  tab: ActivityTab,
  signal?: AbortSignal
) =>
  requestJson(
    ActivityPage,
    `/v1/chat/activity?${new URLSearchParams({ workspaceId, tab })}`,
    { signal }
  );

export const fetchThreads = async (
  workspaceId: ChatWorkspaceId,
  signal?: AbortSignal
) =>
  requestJson(
    ThreadsPage,
    `/v1/chat/threads?${new URLSearchParams({ workspaceId })}`,
    { signal }
  );

export const fetchEmoji = async (
  workspaceId: ChatWorkspaceId,
  signal?: AbortSignal
) =>
  requestJson(Schema.Array(ChatEmoji), `${workspacePath(workspaceId)}/emoji`, {
    signal,
  });

export const fetchChatEvents = async (
  workspaceId: ChatWorkspaceId,
  after: number,
  signal?: AbortSignal
) =>
  requestJson(
    ChatEventPage,
    `/v1/chat/events/list?${new URLSearchParams({ workspaceId, after: String(after) })}`,
    { signal }
  );
