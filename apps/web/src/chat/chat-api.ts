import { ChatEmoji, Member } from "@avazal/schema/chat";
import {
  ActivityPage,
  type ActivityTab,
  ChatEventPage,
  ChatProviders,
  ConversationDetail,
  MessagePage,
  SidebarPage,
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

const getJson = async (path: string) => (await request(path)).json();

export const fetchWorkspaces = async () =>
  decodeWorkspaces(await getJson("/v1/chat/workspaces"));

export const fetchChatProviders = async () =>
  decodeProviders(await getJson("/v1/chat/providers"));

export const fetchSidebar = async (workspaceId: ChatWorkspaceId) =>
  decodeSidebar(
    await getJson(`/v1/chat/sidebar?${new URLSearchParams({ workspaceId })}`)
  );

export const fetchConversation = async (conversationId: ConversationId) =>
  decodeDetail(await getJson(`/v1/chat/conversations/${conversationId}`));

export interface OlderCursor {
  readonly before: ExternalId;
  readonly limit: number;
}

export const fetchMessages = async (
  conversationId: ConversationId,
  older?: OlderCursor
) =>
  decodeMessages(
    await getJson(
      `/v1/chat/conversations/${conversationId}/messages${
        older === undefined
          ? ""
          : `?${new URLSearchParams({ before: older.before, limit: String(older.limit) })}`
      }`
    )
  );

export const fetchReplies = async (
  conversationId: ConversationId,
  rootId: ExternalId
) =>
  decodeThread(
    await getJson(
      `/v1/chat/conversations/${conversationId}/messages/${encodeURIComponent(rootId)}/replies`
    )
  );

export const fetchActivity = async (
  workspaceId: ChatWorkspaceId,
  tab: ActivityTab
) =>
  decodeActivity(
    await getJson(
      `/v1/chat/activity?${new URLSearchParams({ workspaceId, tab })}`
    )
  );

export const fetchThreads = async (workspaceId: ChatWorkspaceId) =>
  decodeThreads(
    await getJson(`/v1/chat/threads?${new URLSearchParams({ workspaceId })}`)
  );

export const fetchEmoji = async (workspaceId: ChatWorkspaceId) =>
  decodeEmoji(await getJson(`/v1/chat/workspaces/${workspaceId}/emoji`));

export const fetchChatEvents = async (
  workspaceId: ChatWorkspaceId,
  after: number
) =>
  decodeEvents(
    await getJson(
      `/v1/chat/events/list?${new URLSearchParams({ workspaceId, after: String(after) })}`
    )
  );

export const fetchMembers = async (
  workspaceId: ChatWorkspaceId,
  query: string
) =>
  decodeMembers(
    await getJson(
      `/v1/chat/workspaces/${workspaceId}/members?${new URLSearchParams({ query })}`
    )
  );
