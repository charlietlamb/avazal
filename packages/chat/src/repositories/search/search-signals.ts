import { chatConversation, chatMessage, chatReaction } from "@avazal/db/schema";
import { and, count, eq, gte, inArray, isNull } from "drizzle-orm";
import { Clock, Effect } from "effect";
import type { MessageRow } from "../db/rows";
import type { Db } from "../db/tx";
import type { Viewer } from "../db/viewer";

const ACTIVITY_DAYS = 90;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface SearchSignals {
  readonly authors: ReadonlyMap<string, number>;
  readonly conversations: ReadonlyMap<string, number>;
  readonly reactions: ReadonlyMap<string, number>;
}

const keyOf = (conversationId: string, messageId: string) =>
  `${conversationId}:${messageId}`;

const viewerActivity = (db: Db, viewer: Viewer, since: Date) =>
  db
    .select({
      conversationId: chatMessage.conversationId,
      partner: chatConversation.dmMemberExternalId,
      sent: count(),
    })
    .from(chatMessage)
    .innerJoin(
      chatConversation,
      eq(chatConversation.id, chatMessage.conversationId)
    )
    .where(
      and(
        eq(chatMessage.workspaceId, viewer.workspace.id),
        eq(chatMessage.authorExternalId, viewer.memberId),
        gte(chatMessage.sentAt, since),
        isNull(chatMessage.deletedAt)
      )
    )
    .groupBy(chatMessage.conversationId, chatConversation.dmMemberExternalId);

const reactionCounts = (db: Db, messages: readonly MessageRow[]) =>
  db
    .select({
      conversationId: chatReaction.conversationId,
      messageId: chatReaction.messageId,
      total: count(),
    })
    .from(chatReaction)
    .where(
      and(
        inArray(chatReaction.conversationId, [
          ...new Set(messages.map((message) => message.conversationId)),
        ]),
        inArray(
          chatReaction.messageId,
          messages.map((message) => message.externalId)
        )
      )
    )
    .groupBy(chatReaction.conversationId, chatReaction.messageId);

export const searchSignals = (
  db: Db,
  viewer: Viewer,
  messages: readonly MessageRow[]
): Effect.Effect<SearchSignals> =>
  Effect.gen(function* () {
    if (messages.length === 0) {
      return {
        authors: new Map(),
        conversations: new Map(),
        reactions: new Map(),
      };
    }
    const now = yield* Clock.currentTimeMillis;
    const [activity, reactions] = yield* Effect.all(
      [
        Effect.promise(() =>
          viewerActivity(db, viewer, new Date(now - ACTIVITY_DAYS * DAY_MS))
        ),
        Effect.promise(() => reactionCounts(db, messages)),
      ],
      { concurrency: "unbounded" }
    );
    return {
      conversations: new Map(
        activity.map((row) => [row.conversationId, row.sent])
      ),
      authors: new Map(
        activity.flatMap((row) =>
          row.partner === null ? [] : [[row.partner, row.sent] as const]
        )
      ),
      reactions: new Map(
        reactions.map((row) => [
          keyOf(row.conversationId, row.messageId),
          row.total,
        ])
      ),
    };
  }).pipe(Effect.withSpan("searchSignals"));

export const signalsFor = (signals: SearchSignals, message: MessageRow) => ({
  authorAffinity:
    message.authorExternalId === null
      ? 0
      : (signals.authors.get(message.authorExternalId) ?? 0),
  conversationAffinity: signals.conversations.get(message.conversationId) ?? 0,
  reactions:
    signals.reactions.get(keyOf(message.conversationId, message.externalId)) ??
    0,
  pinned: message.isPinned,
  replies: message.replyCount,
});
