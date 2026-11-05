import { ChatLink } from "@avazal/schema/chat-api";
import type {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat-ids";
import { conversationPath, messagePath, workspacePath } from "@/chat/chat-http";
import { requestJson } from "@/lib/api";

const linkAt = async (path: string) =>
  (await requestJson(ChatLink, `${path}/link`)).url;

export const fetchPermalink = (
  conversationId: ConversationId,
  messageId: ExternalId
) => linkAt(messagePath(conversationId, messageId));

export const fetchConversationLink = (conversationId: ConversationId) =>
  linkAt(conversationPath(conversationId));

export const fetchWorkspaceLink = (workspaceId: ChatWorkspaceId) =>
  linkAt(workspacePath(workspaceId));
