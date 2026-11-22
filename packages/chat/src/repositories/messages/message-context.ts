import type { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { chatMessage } from "@avazal/db/schema";
import type { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import type { MessageFields } from "@avazal/schema/chat/messages/message";
import { and, desc, eq, isNull, lt, or } from "drizzle-orm";
import { Effect, Option } from "effect";
import { type MessageRow, messageFieldsFromRow } from "../db/rows";
import type { Db } from "../db/tx";
import { ChatMessages } from "../sealing/sealed-tables";
import { anchorRow } from "./message-stream";
import { showsInChannelSql } from "./message-visibility";

export interface MessageContext {
  readonly earlier: readonly MessageFields[];
  readonly message: MessageFields;
}

const isReply = (row: MessageRow) =>
  row.threadRootId !== null && row.threadRootId !== row.externalId;

const earlierRows = (db: Db, anchor: MessageRow, limit: number) =>
  db
    .select()
    .from(chatMessage)
    .where(
      and(
        eq(chatMessage.conversationId, anchor.conversationId),
        lt(chatMessage.sentAt, anchor.sentAt),
        isNull(chatMessage.deletedAt),
        isReply(anchor)
          ? or(
              eq(chatMessage.threadRootId, anchor.threadRootId ?? ""),
              eq(chatMessage.externalId, anchor.threadRootId ?? "")
            )
          : showsInChannelSql
      )
    )
    .orderBy(desc(chatMessage.sentAt))
    .limit(limit);

export const messageContext = (
  db: Db,
  sealed: typeof SealedTables.Service,
  conversationId: ConversationId,
  messageId: ExternalId,
  limit: number
) =>
  Effect.gen(function* () {
    const anchor = yield* Effect.promise(() =>
      anchorRow(db, conversationId, messageId)
    );
    if (anchor === undefined || anchor.deletedAt !== null) {
      return Option.none<MessageContext>();
    }
    const earlier = yield* Effect.promise(() =>
      earlierRows(db, anchor, limit)
    );
    const [opened, ...openedEarlier] = yield* sealed.open(ChatMessages, [
      anchor,
      ...earlier.reverse(),
    ]);
    return Option.fromNullable(opened).pipe(
      Option.map(
        (row): MessageContext => ({
          message: messageFieldsFromRow(row),
          earlier: openedEarlier.map(messageFieldsFromRow),
        })
      )
    );
  });
