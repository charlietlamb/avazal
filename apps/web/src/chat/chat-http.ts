import type {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat-ids";
import { request } from "@/mail/mail-api";

export const json = async (path: string, init?: RequestInit) =>
  (await request(path, init)).json();

export const workspacePath = (workspaceId: ChatWorkspaceId) =>
  `/v1/chat/workspaces/${workspaceId}`;

export const conversationPath = (conversationId: ConversationId) =>
  `/v1/chat/conversations/${conversationId}`;

export const messagePath = (
  conversationId: ConversationId,
  messageId: ExternalId
) =>
  `${conversationPath(conversationId)}/messages/${encodeURIComponent(messageId)}`;
