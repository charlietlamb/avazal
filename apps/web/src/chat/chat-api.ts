import { ChatEmoji, Member } from "@avazal/schema/chat";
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
import { request } from "@/mail/mail-api";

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
const decodeMembers = Schema.decodeUnknownSync(Schema.Array(Member));

const getJson = async (path: string, signal?: AbortSignal) =>
  (await request(path, { signal })).json();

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
) =>
  decodeDetail(
    await getJson(`/v1/chat/conversations/${conversationId}`, signal)
  );

export interface OlderCursor {
  readonly before: ExternalId;
  readonly limit: number;
}

export const fetchMessages = async (
  conversationId: ConversationId,
  older?: OlderCursor | { readonly around: ExternalId },
  signal?: AbortSignal
) =>
  decodeMessages(
    await getJson(
      `/v1/chat/conversations/${conversationId}/messages${
        older === undefined
          ? ""
          : `?${new URLSearchParams("around" in older ? { around: older.around } : { before: older.before, limit: String(older.limit) })}`
      }`,
      signal
    )
  );

export const fetchReplies = async (
  conversationId: ConversationId,
  rootId: ExternalId,
  signal?: AbortSignal
) =>
  decodeThread(
    await getJson(
      `/v1/chat/conversations/${conversationId}/messages/${encodeURIComponent(rootId)}/replies`,
      signal
    )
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
) =>
  decodeEmoji(
    await getJson(`/v1/chat/workspaces/${workspaceId}/emoji`, signal)
  );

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

export const fetchMembers = async (
  workspaceId: ChatWorkspaceId,
  query: string,
  signal?: AbortSignal
) =>
  decodeMembers(
    await getJson(
      `/v1/chat/workspaces/${workspaceId}/members?${new URLSearchParams({ query })}`,
      signal
    )
  );
