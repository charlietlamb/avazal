import { chatMessage, chatReaction } from "@avazal/db/schema";
import type { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import { and, eq, isNull } from "drizzle-orm";
import type { ChatChangeOf } from "../../domain/changes";
import type { ApplyContext } from "./apply-context";

interface ReactionRow {
  readonly emoji: string;
  readonly memberId: ExternalId;
  readonly url?: string;
}

const liveAuthor = async (
  context: ApplyContext,
  conversationId: ConversationId,
  messageId: ExternalId
) => {
  const [message] = await context.tx
    .select({ authorExternalId: chatMessage.authorExternalId })
    .from(chatMessage)
    .where(
      and(
        eq(chatMessage.conversationId, conversationId),
        eq(chatMessage.externalId, messageId),
        isNull(chatMessage.deletedAt)
      )
    );
  return message;
};

const insertReactions = async (
  context: ApplyContext,
  conversationId: ConversationId,
  messageId: ExternalId,
  reactions: readonly ReactionRow[]
) => {
  const message = await liveAuthor(context, conversationId, messageId);
  if (message === undefined || reactions.length === 0) {
    return;
  }
  await context.tx
    .insert(chatReaction)
    .values(
      reactions.map((reaction) => ({
        conversationId,
        messageId,
        emoji: reaction.emoji,
        memberExternalId: reaction.memberId,
        url: reaction.url ?? null,
        organizationId: context.organizationId,
        workspaceId: context.workspaceId,
        messageAuthorExternalId: message.authorExternalId,
        createdAt: context.now,
      }))
    )
    .onConflictDoNothing();
};

const emitChanged = (
  context: ApplyContext,
  conversationId: ConversationId,
  messageId: ExternalId
) => context.emit({ _tag: "reactions.changed", conversationId, messageId });

export const addReaction = async (
  context: ApplyContext,
  change: ChatChangeOf<"ReactionAdded">
) => {
  const conversationId = context.conversations.get(change.conversationId);
  if (conversationId === undefined) {
    return;
  }
  await insertReactions(context, conversationId, change.messageId, [change]);
  emitChanged(context, conversationId, change.messageId);
};

export const removeReaction = async (
  context: ApplyContext,
  change: ChatChangeOf<"ReactionRemoved">
) => {
  const conversationId = context.conversations.get(change.conversationId);
  if (conversationId === undefined) {
    return;
  }
  await context.tx
    .delete(chatReaction)
    .where(
      and(
        eq(chatReaction.conversationId, conversationId),
        eq(chatReaction.messageId, change.messageId),
        eq(chatReaction.emoji, change.emoji),
        eq(chatReaction.memberExternalId, change.memberId)
      )
    );
  emitChanged(context, conversationId, change.messageId);
};

export const replaceReactions = async (
  context: ApplyContext,
  change: ChatChangeOf<"ReactionsReplaced">
) => {
  const conversationId = context.conversations.get(change.conversationId);
  if (conversationId === undefined) {
    return;
  }
  await context.tx
    .delete(chatReaction)
    .where(
      and(
        eq(chatReaction.conversationId, conversationId),
        eq(chatReaction.messageId, change.messageId)
      )
    );
  await insertReactions(
    context,
    conversationId,
    change.messageId,
    change.reactions.flatMap((reaction) =>
      reaction.memberIds.map((memberId) => ({
        emoji: reaction.emoji,
        memberId,
        ...(reaction.url === undefined ? {} : { url: reaction.url }),
      }))
    )
  );
  emitChanged(context, conversationId, change.messageId);
};
