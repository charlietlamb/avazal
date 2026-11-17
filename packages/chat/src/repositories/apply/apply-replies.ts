import { chatMention, chatMessage, chatThreadState } from "@avazal/db/schema";
import {
  type ConversationId,
  type ExternalId,
  toExternalId,
} from "@avazal/schema/chat/ids";
import { mentionTargets } from "@avazal/schema/chat/messages/rich-text";
import { and, desc, eq, isNull, ne, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { IncomingMessage } from "../../domain/changes";
import { type ApplyContext, accountsOf } from "./apply-context";

export interface NewReply {
  readonly conversationId: ConversationId;
  readonly message: IncomingMessage;
}

const replierOf = (message: IncomingMessage): ExternalId | null => {
  if (message.author._tag === "Member") {
    return message.author.memberId;
  }
  return message.author._tag === "App"
    ? (message.author.memberId ?? null)
    : null;
};

const reply = alias(chatMessage, "reply");

const storedReplies = (conversationId: ConversationId, rootId: ExternalId) =>
  and(
    eq(reply.conversationId, conversationId),
    eq(reply.threadRootId, rootId),
    ne(reply.externalId, rootId),
    isNull(reply.deletedAt)
  );

const withReplier = (memberId: ExternalId | null) =>
  memberId === null
    ? chatMessage.replyMemberIds
    : sql`case when ${memberId} = any(${chatMessage.replyMemberIds}) then ${chatMessage.replyMemberIds} else array_append(${chatMessage.replyMemberIds}, ${memberId}::text) end`;

export const rootOf = (message: IncomingMessage): ExternalId | null =>
  message.thread === null || message.thread.rootId === message.id
    ? null
    : message.thread.rootId;

const followThread = async (
  context: ApplyContext,
  conversationId: ConversationId,
  rootId: ExternalId,
  memberIds: readonly (string | null)[]
) => {
  const accountIds = [
    ...new Set(
      memberIds.flatMap((memberId) =>
        memberId === null ? [] : accountsOf(context, toExternalId(memberId))
      )
    ),
  ];
  if (accountIds.length === 0) {
    return;
  }
  await context.tx
    .insert(chatThreadState)
    .values(
      accountIds.map((accountId) => ({
        accountId,
        conversationId,
        rootMessageId: rootId,
        organizationId: context.organizationId,
        following: true,
        lastReadMessageId: null,
        source: "avazal" as const,
      }))
    )
    .onConflictDoUpdate({
      target: [
        chatThreadState.accountId,
        chatThreadState.conversationId,
        chatThreadState.rootMessageId,
      ],
      set: { following: true },
      setWhere: eq(chatThreadState.source, "avazal"),
    });
};

const LATE_ROOT_REPLIES = 50;

export const adoptEarlyReplies = async (
  context: ApplyContext,
  roots: readonly NewReply[]
) => {
  for (const written of roots) {
    if (rootOf(written.message) !== null) {
      continue;
    }
    const replies = await context.tx
      .select({ id: reply.externalId })
      .from(reply)
      .where(storedReplies(written.conversationId, written.message.id))
      .orderBy(desc(reply.sentAt))
      .limit(LATE_ROOT_REPLIES);
    if (replies.length === 0) {
      continue;
    }
    await followThread(context, written.conversationId, written.message.id, [
      replierOf(written.message),
      ...mentionTargets(written.message.content),
    ]);
    for (const early of replies) {
      context.emit({
        _tag: "message.upserted",
        conversationId: written.conversationId,
        messageId: toExternalId(early.id),
      });
    }
  }
};

export const countReplies = async (
  context: ApplyContext,
  replies: readonly NewReply[]
) => {
  for (const written of replies) {
    const rootId = rootOf(written.message);
    if (rootId === null) {
      continue;
    }
    const [root] = await context.tx
      .update(chatMessage)
      .set({
        replyCount: sql`greatest(${chatMessage.replyCount}, (${context.tx.select({ count: sql`count(*)::int` }).from(reply).where(storedReplies(written.conversationId, rootId))}))`,
        threadRootId: sql`coalesce(${chatMessage.threadRootId}, ${chatMessage.externalId})`,
        replyMemberIds: withReplier(replierOf(written.message)),
        latestReplyAt: sql`greatest(${chatMessage.latestReplyAt}, ${written.message.sentAt}::timestamptz)`,
        syncedAt: context.now,
      })
      .where(
        and(
          eq(chatMessage.conversationId, written.conversationId),
          eq(chatMessage.externalId, rootId)
        )
      )
      .returning({ authorId: chatMessage.authorExternalId });
    const rootMentions = await context.tx
      .select({ target: chatMention.target })
      .from(chatMention)
      .where(
        and(
          eq(chatMention.conversationId, written.conversationId),
          eq(chatMention.messageId, rootId)
        )
      );
    await followThread(context, written.conversationId, rootId, [
      replierOf(written.message),
      root?.authorId ?? null,
      ...mentionTargets(written.message.content),
      ...rootMentions.map((mention) => mention.target),
    ]);
    context.emit({
      _tag: "message.upserted",
      conversationId: written.conversationId,
      messageId: rootId,
    });
  }
};
