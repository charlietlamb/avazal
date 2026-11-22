import { SentNotices } from "@avazal/chat/ports/sent-notices";
import { Database } from "@avazal/db/client";
import { chatConversation } from "@avazal/db/schema";
import { NOTICE_TITLE } from "@avazal/schema/ambient/effects";
import { noticePath } from "@avazal/schema/chat/notices/notice";
import type { Session } from "@avazal/schema/principal";
import { and, eq, inArray } from "drizzle-orm";
import { Effect, Layer } from "effect";
import { ReceiptStore } from "../repositories/receipt-store";

const NOTICE_BODY = "From Avazal";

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
          (receipt) =>
            receipt.effect._tag === "Notify"
              ? [{ receipt, effect: receipt.effect }]
              : []
        );
        const workspaces = yield* workspacesOf(
          session,
          sent.map(({ effect }) => effect.conversationId)
        );
        return sent.flatMap(({ receipt, effect }) => {
          const workspaceId = workspaces.get(effect.conversationId);
          if (workspaceId === undefined) {
            return [];
          }
          const place = {
            conversationId: effect.conversationId,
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
