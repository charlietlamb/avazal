import {
  chatMention,
  chatMessage,
  chatMessageFile,
  chatReaction,
} from "@avazal/db/schema";
import { EMPTY_RICH_TEXT } from "@avazal/schema/chat/messages/rich-text";
import { and, eq, isNull, sql } from "drizzle-orm";
import type { ChatChangeOf } from "../../domain/changes";
import { ChatMessages } from "../sealing/sealed-tables";
import type { ApplyContext } from "./apply-context";

export const pinMessage = async (
  context: ApplyContext,
  change: ChatChangeOf<"MessagePinned">
) => {
  const conversationId = context.conversations.get(change.conversationId);
  if (conversationId === undefined) {
    return;
  }
  const updated = await context.tx
    .update(chatMessage)
    .set({ isPinned: change.pinned, syncedAt: context.now })
    .where(
      and(
        eq(chatMessage.conversationId, conversationId),
        eq(chatMessage.externalId, change.messageId),
        isNull(chatMessage.deletedAt)
      )
    )
    .returning({ externalId: chatMessage.externalId });
  if (updated.length > 0) {
    context.emit({
      _tag: "message.upserted",
      conversationId,
      messageId: change.messageId,
    });
  }
};

export const deleteMessage = async (
  context: ApplyContext,
  change: ChatChangeOf<"MessageDeleted">
) => {
  const conversationId = context.conversations.get(change.conversationId);
  if (conversationId === undefined) {
    return;
  }
  const [emptied] = await context.run(
    context.sealed.seal(ChatMessages, [
      {
        conversationId,
        externalId: change.messageId,
        organizationId: context.organizationId,
        workspaceId: context.workspaceId,
        sentAt: change.deletedAt,
        kind: "message",
        content: EMPTY_RICH_TEXT,
        attachments: [],
        appProfile: null,
        system: null,
        systemKind: null,
        deletedAt: change.deletedAt,
        syncedAt: context.now,
      },
    ])
  );
  if (emptied === undefined) {
    return;
  }
  await context.tx
    .insert(chatMessage)
    .values({ ...emptied, searchTerms: [] })
    .onConflictDoUpdate({
      target: [chatMessage.conversationId, chatMessage.externalId],
      set: {
        content: emptied.content,
        attachments: emptied.attachments,
        searchTerms: [],
        system: null,
        systemKind: null,
        editedAt: null,
        isPinned: false,
        deletedAt: sql`least(coalesce(${chatMessage.deletedAt}, excluded.deleted_at), excluded.deleted_at)`,
        syncedAt: context.now,
      },
    });
  for (const table of [chatMention, chatReaction, chatMessageFile]) {
    await context.tx
      .delete(table)
      .where(
        and(
          eq(table.conversationId, conversationId),
          eq(table.messageId, change.messageId)
        )
      );
  }
  context.emit({
    _tag: "message.deleted",
    conversationId,
    messageId: change.messageId,
  });
};
