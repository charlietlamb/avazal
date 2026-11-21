import { ChatEventPage } from "@avazal/schema/chat/api/events";
import {
  ActivityPage,
  type ActivityTab,
  ConversationDetail,
  MessagePage,
  PagesResponse,
  SidebarPage,
  type SidebarScope,
  ThreadPage,
  ThreadPagesResponse,
  type ThreadRef,
  ThreadsPage,
} from "@avazal/schema/chat/api/read";
import {
  ChatProviders,
  WorkspaceConnection,
} from "@avazal/schema/chat/api/workspaces";
import { ChatEmoji } from "@avazal/schema/chat/chat";
import type {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import { Schema } from "effect";
import {
  conversationPath,
  messagePath,
  workspacePath,
} from "@/chat/api/chat-http";
import { jsonBody, requestJson } from "@/lib/network/api";

export const fetchChatEvents = async (
  workspaceId: ChatWorkspaceId,
  after: number
) =>
  requestJson(
    ChatEventPage,
    `/v1/chat/events/list?${new URLSearchParams({ workspaceId, after: `${after}` })}`
  );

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

export const fetchPages = async (
  workspaceId: ChatWorkspaceId,
  conversationIds: readonly ConversationId[],
  signal?: AbortSignal
) =>
  (
    await requestJson(PagesResponse, `${workspacePath(workspaceId)}/pages`, {
      ...jsonBody("POST", { conversationIds }),
      signal,
    })
  ).pages;

export const fetchThreadPages = async (
  workspaceId: ChatWorkspaceId,
  threads: readonly ThreadRef[],
  signal?: AbortSignal
) =>
  (
    await requestJson(
      ThreadPagesResponse,
      `${workspacePath(workspaceId)}/threads`,
      { ...jsonBody("POST", { threads }), signal }
    )
  ).threads;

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
  limit: number,
  signal?: AbortSignal
) =>
  requestJson(
    ThreadsPage,
    `/v1/chat/threads?${new URLSearchParams({ workspaceId, limit: `${limit}` })}`,
    { signal }
  );

export const fetchEmoji = async (
  workspaceId: ChatWorkspaceId,
  signal?: AbortSignal
) =>
  requestJson(Schema.Array(ChatEmoji), `${workspacePath(workspaceId)}/emoji`, {
    signal,
  });
