import {
  ChatLink,
  type ConversationLinkQuery,
} from "@avazal/schema/chat/api/read";
import type {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import type { ProviderLink } from "@avazal/schema/providers/link";
import {
  conversationPath,
  messagePath,
  workspacePath,
} from "@/chat/api/chat-http";
import { requestJson } from "@/lib/network/api";

const linkAt = (path: string, query = "") =>
  requestJson(ChatLink, `${path}/link${query}`);

const providerLinkAt = async (
  path: string,
  query = ""
): Promise<ProviderLink> => {
  const { appUrl, url } = await linkAt(path, query);
  return { appUrl: appUrl ?? url, webUrl: url };
};

const focusQuery = ({ message, thread }: ConversationLinkQuery) => {
  const query = new URLSearchParams();
  if (message !== undefined) {
    query.set("message", message);
  }
  if (thread !== undefined) {
    query.set("thread", thread);
  }
  return query.size === 0 ? "" : `?${query}`;
};

export const fetchPermalink = async (
  conversationId: ConversationId,
  messageId: ExternalId
) => (await linkAt(messagePath(conversationId, messageId))).url;

export const fetchConversationLink = (
  conversationId: ConversationId,
  focus: ConversationLinkQuery = {}
) => providerLinkAt(conversationPath(conversationId), focusQuery(focus));

export const fetchWorkspaceLink = (workspaceId: ChatWorkspaceId) =>
  providerLinkAt(workspacePath(workspaceId));
