import { ChatEmoji } from "@avazal/schema/chat";
import {
  ActivityPage,
  type ActivityTab,
  ChatEventPage,
  ChatProviders,
  ConversationDetail,
  MessagePage,
  SidebarPage,
  type SidebarScope,
  ThreadPage,
  ThreadsPage,
  WorkspaceConnection,
} from "@avazal/schema/chat-api";
import type {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat-ids";
import { Schema } from "effect";
import {
  conversationPath,
  json,
  messagePath,
  workspacePath,
} from "@/chat/chat-http";

const decodeWorkspaces = Schema.decodeUnknownSync(
  Schema.Array(WorkspaceConnection)
);
const decodeProviders = Schema.decodeUnknownSync(ChatProviders);
const decodeDetail = Schema.decodeUnknownSync(ConversationDetail);
const decodeSidebar = Schema.decodeUnknownSync(SidebarPage);
const decodeMessages = Schema.decodeUnknownSync(MessagePage);
const decodeThread = Schema.decodeUnknownSync(ThreadPage);
const decodeActivity = Schema.decodeUnknownSync(ActivityPage);
const decodeThreads = Schema.decodeUnknownSync(ThreadsPage);
const decodeEmoji = Schema.decodeUnknownSync(Schema.Array(ChatEmoji));
const decodeEvents = Schema.decodeUnknownSync(ChatEventPage);

const getJson = (path: string, signal?: AbortSignal) => json(path, { signal });

export const fetchWorkspaces = async (signal?: AbortSignal) =>
  decodeWorkspaces(await getJson("/v1/chat/workspaces", signal));

export const fetchChatProviders = async (signal?: AbortSignal) =>
  decodeProviders(await getJson("/v1/chat/providers", signal));

export const fetchSidebar = async (
  workspaceId: ChatWorkspaceId,
  signal?: AbortSignal,
  scope: SidebarScope = "imported"
) =>
  decodeSidebar(
    await getJson(
      `/v1/chat/sidebar?${new URLSearchParams({ workspaceId, scope })}`,
      signal
    )
  );

export const fetchConversation = async (
  conversationId: ConversationId,
  signal?: AbortSignal
) => decodeDetail(await getJson(conversationPath(conversationId), signal));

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
  decodeMessages(
    await getJson(
      `${conversationPath(conversationId)}/messages${messagesQueryString(older)}`,
      signal
    )
  );

export const fetchReplies = async (
  conversationId: ConversationId,
  rootId: ExternalId,
  signal?: AbortSignal
) =>
  decodeThread(
    await getJson(`${messagePath(conversationId, rootId)}/replies`, signal)
  );

export const fetchActivity = async (
  workspaceId: ChatWorkspaceId,
  tab: ActivityTab,
  signal?: AbortSignal
) =>
  decodeActivity(
    await getJson(
      `/v1/chat/activity?${new URLSearchParams({ workspaceId, tab })}`,
      signal
    )
  );

export const fetchThreads = async (
  workspaceId: ChatWorkspaceId,
  signal?: AbortSignal
) =>
  decodeThreads(
    await getJson(
      `/v1/chat/threads?${new URLSearchParams({ workspaceId })}`,
      signal
    )
  );

export const fetchEmoji = async (
  workspaceId: ChatWorkspaceId,
  signal?: AbortSignal
) => decodeEmoji(await getJson(`${workspacePath(workspaceId)}/emoji`, signal));

export const fetchChatEvents = async (
  workspaceId: ChatWorkspaceId,
  after: number,
  signal?: AbortSignal
) =>
  decodeEvents(
    await getJson(
      `/v1/chat/events/list?${new URLSearchParams({ workspaceId, after: String(after) })}`,
      signal
    )
  );
