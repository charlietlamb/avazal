import {
  chatConversation,
  chatMember,
  chatMessage,
  chatWorkspace,
} from "@avazal/db/schema";
import { and, eq } from "drizzle-orm";

export const messageAuthorColumns = {
  authorExternalId: chatMessage.authorExternalId,
  appExternalId: chatMessage.appExternalId,
  kind: chatConversation.kind,
  shared: chatConversation.shared,
  homeOrg: chatWorkspace.externalId,
  memberKind: chatMember.kind,
  orgExternalId: chatMember.orgExternalId,
  isGuest: chatMember.isGuest,
};

export const messageConversation = eq(
  chatConversation.id,
  chatMessage.conversationId
);
export const messageWorkspace = eq(chatWorkspace.id, chatMessage.workspaceId);
export const messageAuthor = and(
  eq(chatMember.workspaceId, chatMessage.workspaceId),
  eq(chatMember.externalId, chatMessage.authorExternalId)
);
