import { chatMessage, chatThreadState } from "@avazal/db/schema";
import {
  type ConversationId,
  type ExternalId,
  toExternalId,
} from "@avazal/schema/chat/ids";
import { and, eq, isNull, ne, sql } from "drizzle-orm";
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
    await followThread(context, written.conversationId, rootId, [
      replierOf(written.message),
      root?.authorId ?? null,
    ]);
    context.emit({
      _tag: "message.upserted",
      conversationId: written.conversationId,
      messageId: rootId,
    });
  }
};
