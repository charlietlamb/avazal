import {
  chatAccount,
  chatConversation,
  chatMembership,
  chatMessage,
  chatThreadState,
} from "@avazal/db/schema";
import type { Session } from "@avazal/schema/principal";
import {
  and,
  eq,
  isNull,
  ne,
  notExists,
  type SQLWrapper,
  sql,
} from "drizzle-orm";
import { importable } from "../db/importable";
import { keyed } from "../db/keyed";
import type { Db, Tx } from "../db/tx";
import { ownedBy } from "../db/viewer";
import { joinedMembership } from "../members/membership";
import { showsInChannelSql } from "../messages/message-visibility";
import { outsideDnd } from "./notice-offer-dnd";

export const messageRef = (id: string) => {
  const [conversation, message] = id.split("\u0000");
  return conversation && message ? ([conversation, message] as const) : null;
};

const readThrough = (at: SQLWrapper, id: SQLWrapper) =>
  sql`(${chatMessage.sentAt}, ${chatMessage.externalId}) <=
    (coalesce(${at}, '-infinity'::timestamptz), coalesce(${id}, ''))`;

const unreadMessage = (db: Db | Tx) =>
  and(
    sql`not (${showsInChannelSql} and ${readThrough(
      chatMembership.lastReadAt,
      chatMembership.lastReadMessageId
    )})`,
    notExists(
      db
        .select({ root: chatThreadState.rootMessageId })
        .from(chatThreadState)
        .where(
          and(
            eq(chatThreadState.accountId, chatMembership.accountId),
            eq(chatThreadState.conversationId, chatMessage.conversationId),
            eq(chatThreadState.rootMessageId, chatMessage.threadRootId),
            ne(chatThreadState.rootMessageId, chatMessage.externalId),
            readThrough(
              chatThreadState.lastReadAt,
              chatThreadState.lastReadMessageId
            )
          )
        )
    )
  );

export const availableMessages = (
  db: Db | Tx,
  session: Session,
  refs: readonly (readonly [string, string])[],
  now: Date
) =>
  db
    .select({
      conversationId: chatMessage.conversationId,
      messageId: chatMessage.externalId,
    })
    .from(chatMessage)
    .innerJoin(
      chatConversation,
      eq(chatConversation.id, chatMessage.conversationId)
    )
    .innerJoin(
      chatMembership,
      eq(chatMembership.conversationId, chatConversation.id)
    )
    .innerJoin(
      chatAccount,
      and(
        eq(chatAccount.id, chatMembership.accountId),
        eq(chatAccount.workspaceId, chatConversation.workspaceId)
      )
    )
    .where(
      and(
        ownedBy(session),
        importable,
        joinedMembership,
        eq(chatMembership.muted, false),
        isNull(chatMessage.deletedAt),
        isNull(chatMessage.editedAt),
        unreadMessage(db),
        outsideDnd(db, now),
        keyed([chatMessage.conversationId, chatMessage.externalId], refs)
      )
    );
