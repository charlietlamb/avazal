import {
  chatMessage,
  chatReaction,
  chatReactionRemoval,
} from "@avazal/db/schema";
import type { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import { and, eq, gte, isNull, lte, sql } from "drizzle-orm";
import type { ChatChangeOf } from "../../domain/changes";
import { messageKey } from "../../domain/messages/message-key";
import type { ApplyContext } from "./apply-context";

interface ReactionRow {
  readonly at?: Date;
  readonly emoji: string;
  readonly memberId: ExternalId;
  readonly url?: string;
}

const reactionKeyColumns = [
  chatReaction.conversationId,
  chatReaction.messageId,
  chatReaction.emoji,
  chatReaction.memberExternalId,
];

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
  if (reactions.length === 0) {
    return;
  }
  const message = await liveAuthor(context, conversationId, messageId);
  if (message === undefined) {
    return;
  }
  context.freshMessages.delete(messageKey(conversationId, messageId));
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
        createdAt: reaction.at ?? context.now,
      }))
    )
    .onConflictDoUpdate({
      target: reactionKeyColumns,
      set: {
        createdAt: sql`greatest(${chatReaction.createdAt}, excluded.created_at)`,
      },
    });
};

const reactionKey = (reaction: {
  readonly emoji: string;
  readonly memberId: string;
  readonly url?: string | null;
}) => JSON.stringify([reaction.emoji, reaction.memberId, reaction.url ?? null]);

const sameReactions = (
  stored: readonly { emoji: string; memberId: string; url: string | null }[],
  incoming: readonly ReactionRow[]
) => {
  const want = new Set(incoming.map(reactionKey));
  return (
    stored.length === want.size &&
    stored.every((reaction) => want.has(reactionKey(reaction)))
  );
};

const emitChanged = (
  context: ApplyContext,
  conversationId: ConversationId,
  messageId: ExternalId
) => context.emit({ _tag: "reactions.changed", conversationId, messageId });

const removalOf = (
  conversationId: ConversationId,
  change: ChatChangeOf<"ReactionAdded" | "ReactionRemoved">
) =>
  and(
    eq(chatReactionRemoval.conversationId, conversationId),
    eq(chatReactionRemoval.messageId, change.messageId),
    eq(chatReactionRemoval.emoji, change.emoji),
    eq(chatReactionRemoval.memberExternalId, change.memberId)
  );

const removedSince = async (
  context: ApplyContext,
  conversationId: ConversationId,
  change: ChatChangeOf<"ReactionAdded">
) => {
  const [later] = await context.tx
    .select({ removedAt: chatReactionRemoval.removedAt })
    .from(chatReactionRemoval)
    .where(
      and(
        removalOf(conversationId, change),
        gte(chatReactionRemoval.removedAt, change.at)
      )
    );
  return later !== undefined;
};

const markRemoved = async (
  context: ApplyContext,
  conversationId: ConversationId,
  change: ChatChangeOf<"ReactionRemoved">
) => {
  if (
    (await liveAuthor(context, conversationId, change.messageId)) === undefined
  ) {
    return;
  }
  await context.tx
    .insert(chatReactionRemoval)
    .values({
      conversationId,
      messageId: change.messageId,
      emoji: change.emoji,
      memberExternalId: change.memberId,
      organizationId: context.organizationId,
      removedAt: change.at,
    })
    .onConflictDoUpdate({
      target: [
        chatReactionRemoval.conversationId,
        chatReactionRemoval.messageId,
        chatReactionRemoval.emoji,
        chatReactionRemoval.memberExternalId,
      ],
      set: {
        removedAt: sql`greatest(${chatReactionRemoval.removedAt}, excluded.removed_at)`,
      },
    });
};

export const addReaction = async (
  context: ApplyContext,
  change: ChatChangeOf<"ReactionAdded">
) => {
  const conversationId = context.conversations.get(change.conversationId);
  if (
    conversationId === undefined ||
    (await removedSince(context, conversationId, change))
  ) {
    return;
  }
  await context.tx
    .delete(chatReactionRemoval)
    .where(removalOf(conversationId, change));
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
        eq(chatReaction.memberExternalId, change.memberId),
        lte(chatReaction.createdAt, change.at)
      )
    );
  await markRemoved(context, conversationId, change);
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
  const incoming: readonly ReactionRow[] = change.reactions.flatMap(
    (reaction) =>
      reaction.memberIds.map((memberId) => ({
        emoji: reaction.emoji,
        memberId,
        ...(reaction.url === undefined ? {} : { url: reaction.url }),
      }))
  );
  if (context.freshMessages.has(messageKey(conversationId, change.messageId))) {
    if (incoming.length > 0) {
      await insertReactions(
        context,
        conversationId,
        change.messageId,
        incoming
      );
      emitChanged(context, conversationId, change.messageId);
    }
    return;
  }
  const forMessage = and(
    eq(chatReaction.conversationId, conversationId),
    eq(chatReaction.messageId, change.messageId)
  );
  const stored = await context.tx
    .select({
      emoji: chatReaction.emoji,
      memberId: chatReaction.memberExternalId,
      url: chatReaction.url,
    })
    .from(chatReaction)
    .where(forMessage);
  if (sameReactions(stored, incoming)) {
    return;
  }
  await context.tx.delete(chatReaction).where(forMessage);
  await insertReactions(context, conversationId, change.messageId, incoming);
  emitChanged(context, conversationId, change.messageId);
};
