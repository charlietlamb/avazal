import type { ScopeKeys } from "@avazal/crypto/scope-keys";
import { chatConversationMember, chatMember } from "@avazal/db/schema";
import type { Conversation } from "@avazal/schema/chat";
import { and, eq, inArray, ne } from "drizzle-orm";
import { groupTitle } from "../domain/group-title";
import { memberCells, workspaceRowId } from "./sealed-rows";
import type { Db } from "./tx";

const needsTitle = (conversation: Conversation) =>
  conversation.kind === "group" && conversation.name === null;

export const titleGroups = async (
  db: Db,
  keys: ScopeKeys,
  viewerMemberId: string,
  conversations: readonly Conversation[]
): Promise<Conversation[]> => {
  const untitled = conversations.filter(needsTitle);
  if (untitled.length === 0) {
    return [...conversations];
  }
  const rows = await db
    .select({
      conversationId: chatConversationMember.conversationId,
      workspaceId: chatMember.workspaceId,
      externalId: chatMember.externalId,
      name: chatMember.name,
    })
    .from(chatConversationMember)
    .innerJoin(
      chatMember,
      and(
        eq(chatMember.workspaceId, chatConversationMember.workspaceId),
        eq(chatMember.externalId, chatConversationMember.memberExternalId)
      )
    )
    .where(
      and(
        inArray(
          chatConversationMember.conversationId,
          untitled.map((conversation) => conversation.id)
        ),
        ne(chatConversationMember.memberExternalId, viewerMemberId)
      )
    );
  const names = Map.groupBy(rows, (row) => row.conversationId);
  return conversations.map((conversation) =>
    needsTitle(conversation)
      ? {
          ...conversation,
          name: groupTitle(
            (names.get(conversation.id) ?? []).map(
              (row) =>
                memberCells.openSome(keys, workspaceRowId(row), {
                  name: row.name,
                }).name
            )
          ),
        }
      : conversation
  );
};

export const titleGroup = async (
  db: Db,
  keys: ScopeKeys,
  viewerMemberId: string,
  conversation: Conversation
): Promise<Conversation> => {
  const [titled] = await titleGroups(db, keys, viewerMemberId, [conversation]);
  return titled ?? conversation;
};
