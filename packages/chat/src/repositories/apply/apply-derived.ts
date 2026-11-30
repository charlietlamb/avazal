import { chatMention, chatMessageFile } from "@avazal/db/schema";
import type { ConversationId } from "@avazal/schema/chat/ids";
import { mentionTargets } from "@avazal/schema/chat/messages/rich-text";
import { and, eq, inArray } from "drizzle-orm";
import { Array as Arr } from "effect";
import type { IncomingMessage } from "../../domain/changes";
import type { ApplyContext } from "./apply-context";

const CHUNK = 1000;

export interface Located {
  readonly conversationId: ConversationId;
  readonly message: IncomingMessage;
}

export const groupByConversation = <
  A extends { readonly conversationId: string },
>(
  items: readonly A[]
) => Map.groupBy(items, (item) => item.conversationId);

export const clearDerived = async (
  context: ApplyContext,
  rows: readonly Located[]
) => {
  for (const [conversationId, group] of groupByConversation(rows)) {
    const ids = group.map((row) => row.message.id);
    await context.tx
      .delete(chatMention)
      .where(
        and(
          eq(chatMention.conversationId, conversationId),
          inArray(chatMention.messageId, ids)
        )
      );
    await context.tx
      .delete(chatMessageFile)
      .where(
        and(
          eq(chatMessageFile.conversationId, conversationId),
          inArray(chatMessageFile.messageId, ids)
        )
      );
  }
};

export const insertDerived = async (
  context: ApplyContext,
  rows: readonly Located[]
) => {
  const mentions = rows.flatMap((row) =>
    mentionTargets(row.message.content).map((target) => ({
      conversationId: row.conversationId,
      messageId: row.message.id,
      target,
      organizationId: context.organizationId,
      workspaceId: context.workspaceId,
      sentAt: row.message.sentAt,
    }))
  );
  for (const chunk of Arr.chunksOf(mentions, CHUNK)) {
    await context.tx.insert(chatMention).values(chunk);
  }
  const files = rows.flatMap((row) =>
    row.message.fileIds.map((fileExternalId, position) => ({
      conversationId: row.conversationId,
      messageId: row.message.id,
      fileExternalId,
      organizationId: context.organizationId,
      workspaceId: context.workspaceId,
      position,
    }))
  );
  for (const chunk of Arr.chunksOf(files, CHUNK)) {
    await context.tx
      .insert(chatMessageFile)
      .values(chunk)
      .onConflictDoNothing();
  }
};
