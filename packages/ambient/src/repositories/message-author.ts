import {
  chatConversation,
  chatMember,
  chatMessage,
  chatWorkspace,
} from "@avazal/db/schema";
import { and, eq } from "drizzle-orm";

export const messageAuthor = {
  columns: {
    authorExternalId: chatMessage.authorExternalId,
    appExternalId: chatMessage.appExternalId,
    kind: chatConversation.kind,
    shared: chatConversation.shared,
    homeOrg: chatWorkspace.externalId,
    memberKind: chatMember.kind,
    orgExternalId: chatMember.orgExternalId,
    isGuest: chatMember.isGuest,
  },
  conversation: eq(chatConversation.id, chatMessage.conversationId),
  workspace: eq(chatWorkspace.id, chatMessage.workspaceId),
  member: and(
    eq(chatMember.workspaceId, chatMessage.workspaceId),
    eq(chatMember.externalId, chatMessage.authorExternalId)
  ),
};
