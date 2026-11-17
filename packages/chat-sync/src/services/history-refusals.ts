import type { ConversationRefused } from "@avazal/chat/domain/errors";
import { Database } from "@avazal/db/client";
import { chatConversation } from "@avazal/db/schema";
import type { ConversationId } from "@avazal/schema/chat/ids";
import { and, eq, isNotNull, isNull, lte, or } from "drizzle-orm";
import { Clock, Context, Duration, Effect, Layer } from "effect";

export const HISTORY_REFUSAL_WINDOW = Duration.hours(24);

export const historyAllowed = (now: number) =>
  or(
    isNull(chatConversation.historyRefusedAt),
    lte(
      chatConversation.historyRefusedAt,
      new Date(now - Duration.toMillis(HISTORY_REFUSAL_WINDOW))
    )
  );

export class HistoryRefusals extends Context.Tag(
  "@avazal/chat-sync/HistoryRefusals"
)<
  HistoryRefusals,
  {
    readonly mark: (
      conversationId: ConversationId,
      error: ConversationRefused
    ) => Effect.Effect<void>;
    readonly clear: (conversationId: ConversationId) => Effect.Effect<void>;
  }
>() {}

export const HistoryRefusalsLive = Layer.effect(
  HistoryRefusals,
  Effect.gen(function* () {
    const db = yield* Database;

    const mark = (conversationId: ConversationId, error: ConversationRefused) =>
      Effect.gen(function* () {
        const now = new Date(yield* Clock.currentTimeMillis);
        yield* Effect.promise(() =>
          db
            .update(chatConversation)
            .set({ historyRefusedAt: now })
            .where(eq(chatConversation.id, conversationId))
        );
        yield* Effect.logWarning(
          "chat history refused, conversation suppressed"
        ).pipe(Effect.annotateLogs({ conversationId, reason: error.reason }));
      }).pipe(Effect.withSpan("HistoryRefusals.mark"));

    const clear = (conversationId: ConversationId) =>
      Effect.promise(() =>
        db
          .update(chatConversation)
          .set({ historyRefusedAt: null })
          .where(
            and(
              eq(chatConversation.id, conversationId),
              isNotNull(chatConversation.historyRefusedAt)
            )
          )
      ).pipe(Effect.asVoid, Effect.withSpan("HistoryRefusals.clear"));

    return HistoryRefusals.of({ mark, clear });
  })
);
