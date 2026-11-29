import { DraftFailed } from "@avazal/ambient/ports/tracking-reply";
import { ChatMessages } from "@avazal/chat/repositories/sealing/sealed-tables";
import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { chatConversation, chatMessage } from "@avazal/db/schema";
import type { MessageRef } from "@avazal/schema/ambient/classification";
import { plainText } from "@avazal/schema/chat/messages/rich-text";
import { and, desc, eq, isNull, or } from "drizzle-orm";
import { Array as Arr, Context, Effect, Layer } from "effect";
import { THREAD_FACTS_MAX } from "../../services/tracking/reply-facts";

export interface TrackingMessagesShape {
  readonly of: (
    organizationId: string,
    ref: MessageRef
  ) => Effect.Effect<
    {
      readonly ask: string;
      readonly shared: boolean;
      readonly thread: readonly string[];
    },
    DraftFailed
  >;
}

export class TrackingMessages extends Context.Tag(
  "@avazal/ai/TrackingMessages"
)<TrackingMessages, TrackingMessagesShape>() {}

const visibleText = (content: Parameters<typeof plainText>[0]) =>
  plainText(content).trim();

export const TrackingMessagesLive = Layer.effect(
  TrackingMessages,
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* SealedTables;

    const askOf = (organizationId: string, ref: MessageRef) =>
      Effect.promise(() =>
        db
          .select({
            conversationId: chatMessage.conversationId,
            externalId: chatMessage.externalId,
            workspaceId: chatMessage.workspaceId,
            content: chatMessage.content,
            threadRootId: chatMessage.threadRootId,
            shared: chatConversation.shared,
          })
          .from(chatMessage)
          .innerJoin(
            chatConversation,
            eq(chatConversation.id, chatMessage.conversationId)
          )
          .where(
            and(
              eq(chatMessage.organizationId, organizationId),
              eq(chatMessage.conversationId, ref.conversationId),
              eq(chatMessage.externalId, ref.id),
              isNull(chatMessage.deletedAt)
            )
          )
          .limit(1)
      ).pipe(
        Effect.flatMap((rows) => sealed.open(ChatMessages, rows)),
        Effect.flatMap(Arr.head),
        Effect.orElseFail(
          () => new DraftFailed({ message: "tracked message is gone" })
        )
      );

    const threadOf = (
      organizationId: string,
      ref: MessageRef,
      rootId: string
    ) =>
      Effect.promise(() =>
        db
          .select({
            conversationId: chatMessage.conversationId,
            externalId: chatMessage.externalId,
            workspaceId: chatMessage.workspaceId,
            content: chatMessage.content,
          })
          .from(chatMessage)
          .where(
            and(
              eq(chatMessage.organizationId, organizationId),
              eq(chatMessage.conversationId, ref.conversationId),
              eq(chatMessage.kind, "message"),
              isNull(chatMessage.deletedAt),
              or(
                eq(chatMessage.externalId, rootId),
                eq(chatMessage.threadRootId, rootId)
              )
            )
          )
          .orderBy(desc(chatMessage.sentAt), desc(chatMessage.externalId))
          .limit(THREAD_FACTS_MAX)
      ).pipe(
        Effect.flatMap((rows) => sealed.open(ChatMessages, rows)),
        Effect.map((rows) =>
          rows
            .map(({ content }) => visibleText(content))
            .filter((text) => text !== "")
            .reverse()
        )
      );

    const of = (organizationId: string, ref: MessageRef) =>
      Effect.gen(function* () {
        const ask = yield* askOf(organizationId, ref);
        const thread = yield* threadOf(
          organizationId,
          ref,
          ask.threadRootId ?? ask.externalId
        );
        return {
          ask: visibleText(ask.content),
          thread,
          shared: ask.shared !== "none",
        };
      }).pipe(Effect.withSpan("TrackingMessages.of"));

    return TrackingMessages.of({ of });
  })
);
