import { Database } from "@avazal/db/client";
import {
  chatConversation,
  chatDelivery,
  chatEvent,
  chatMessage,
  chatWorkspace,
} from "@avazal/db/schema";
import { ChatWorkspaceId, ConversationId } from "@avazal/schema/chat-ids";
import { and, desc, eq, exists, gt, isNotNull, lt, sql } from "drizzle-orm";
import { Clock, Context, Duration, Effect, Layer, Schema } from "effect";
import { ChatJobs } from "./chat-jobs";

const EVENTS_KEPT = Duration.days(7);
const DELIVERIES_KEPT = Duration.hours(25);
const ACTIVE_WITHIN = Duration.days(1);
const RECONCILE_LIMIT = 100;

const toWorkspaceId = Schema.decodeUnknownSync(ChatWorkspaceId);
const toConversationId = Schema.decodeUnknownSync(ConversationId);

export interface SweepShape {
  readonly sweep: () => Effect.Effect<void>;
}

export class Sweep extends Context.Tag("@avazal/chat-sync/Sweep")<
  Sweep,
  SweepShape
>() {}

const before = (now: number, kept: Duration.Duration) =>
  new Date(now - Duration.toMillis(kept));

export const SweepLive = Layer.effect(
  Sweep,
  Effect.gen(function* () {
    const db = yield* Database;
    const jobs = yield* ChatJobs;

    const prune = (now: number) =>
      Effect.promise(async () => {
        const events = await db
          .delete(chatEvent)
          .where(lt(chatEvent.createdAt, before(now, EVENTS_KEPT)))
          .returning({ seq: chatEvent.seq });
        const deliveries = await db
          .delete(chatDelivery)
          .where(lt(chatDelivery.receivedAt, before(now, DELIVERIES_KEPT)))
          .returning({ id: chatDelivery.deliveryId });
        const expired = await db
          .delete(chatMessage)
          .where(
            exists(
              db
                .select({ one: sql`1` })
                .from(chatWorkspace)
                .where(
                  and(
                    eq(chatWorkspace.id, chatMessage.workspaceId),
                    isNotNull(chatWorkspace.retentionDays),
                    sql`${chatMessage.sentAt} < ${new Date(now)}::timestamptz - ${chatWorkspace.retentionDays} * interval '1 day'`
                  )
                )
            )
          )
          .returning({ id: chatMessage.externalId });
        return {
          events: events.length,
          deliveries: deliveries.length,
          messages: expired.length,
        };
      });

    const active = (now: number) =>
      Effect.promise(() =>
        db
          .select({
            workspaceId: chatConversation.workspaceId,
            conversationId: chatConversation.id,
          })
          .from(chatConversation)
          .innerJoin(
            chatWorkspace,
            eq(chatWorkspace.id, chatConversation.workspaceId)
          )
          .where(
            and(
              eq(chatWorkspace.status, "live"),
              gt(chatConversation.latestMessageAt, before(now, ACTIVE_WITHIN))
            )
          )
          .orderBy(desc(chatConversation.latestMessageAt))
          .limit(RECONCILE_LIMIT)
      );

    const sweep = () =>
      Effect.gen(function* () {
        const now = yield* Clock.currentTimeMillis;
        const pruned = yield* prune(now);
        const conversations = yield* active(now);
        yield* Effect.forEach(
          conversations,
          (row) =>
            jobs
              .enqueue({
                _tag: "ChatReconcile",
                workspaceId: toWorkspaceId(row.workspaceId),
                conversationId: toConversationId(row.conversationId),
              })
              .pipe(Effect.ignoreLogged),
          { discard: true }
        );
        yield* Effect.logInfo("chat sweep done").pipe(
          Effect.annotateLogs({ ...pruned, reconciles: conversations.length })
        );
      }).pipe(Effect.withSpan("Sweep.sweep"));

    return Sweep.of({ sweep });
  })
);
