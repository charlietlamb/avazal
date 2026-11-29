import { SentNotices } from "@avazal/chat/ports/sent-notices";
import { Database } from "@avazal/db/client";
import { chatConversation } from "@avazal/db/schema";
import { NOTICE_TITLE } from "@avazal/schema/ambient/effects";
import { ConversationId } from "@avazal/schema/chat/ids";
import { noticePath } from "@avazal/schema/chat/notices/notice";
import type { Session } from "@avazal/schema/principal";
import { and, eq, inArray } from "drizzle-orm";
import { Effect, Layer, Option, Schema } from "effect";
import { messageOf } from "../domain/links/message-object";
import { ReceiptStore } from "../repositories/receipt-store";

const NOTICE_BODY = "From Avazal";

const decodeConversationId = Schema.decodeUnknownOption(ConversationId);

export const SentNoticesLive = Layer.effect(
  SentNotices,
  Effect.gen(function* () {
    const db = yield* Database;
    const receipts = yield* ReceiptStore;

    const workspacesOf = (session: Session, ids: readonly string[]) =>
      ids.length === 0
        ? Effect.succeed(new Map<string, string>())
        : Effect.map(
            Effect.promise(() =>
              db
                .select({
                  id: chatConversation.id,
                  workspaceId: chatConversation.workspaceId,
                })
                .from(chatConversation)
                .where(
                  and(
                    eq(chatConversation.organizationId, session.organizationId),
                    inArray(chatConversation.id, [...ids])
                  )
                )
            ),
            (rows) => new Map(rows.map((row) => [row.id, row.workspaceId]))
          );

    const between = (session: Session, from: Date, to: Date) =>
      Effect.gen(function* () {
        const sent = (yield* receipts.noticesFor(session, from, to)).flatMap(
          (receipt) => {
            const { effect } = receipt;
            if (effect._tag !== "Notify") {
              return [];
            }
            const message = messageOf(effect.subject);
            return message?.source === "chat"
              ? Option.match(decodeConversationId(message.conversationId), {
                  onNone: () => [],
                  onSome: (conversationId) => [
                    { receipt, effect, conversationId },
                  ],
                })
              : [];
          }
        );
        const workspaces = yield* workspacesOf(
          session,
          sent.map(({ conversationId }) => conversationId)
        );
        return sent.flatMap(({ receipt, effect, conversationId }) => {
          const workspaceId = workspaces.get(conversationId);
          if (workspaceId === undefined) {
            return [];
          }
          const place = {
            conversationId,
            threadRootId: null,
          };
          return [
            {
              id: receipt.id,
              reason: "agent" as const,
              title: NOTICE_TITLE[effect.template],
              body: NOTICE_BODY,
              place,
              path: noticePath({ workspaceId, ...place }),
              at: receipt.at,
            },
          ];
        });
      }).pipe(Effect.withSpan("SentNotices.between"));

    return SentNotices.of({ between });
  })
);
