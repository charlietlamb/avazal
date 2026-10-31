import { ChatProviders } from "@avazal/chat/chat-provider";
import type { ChatJob } from "@avazal/chat/jobs";
import { Database } from "@avazal/db/client";
import {
  chatConversation,
  chatDelivery,
  chatEvent,
  chatMessage,
  chatOperation,
  chatRateBudget,
  chatSyncState,
  chatWorkspace,
} from "@avazal/db/schema";
import { ChatWorkspaceId, ConversationId } from "@avazal/schema/chat-ids";
import { OPERATION_RETENTION_MS } from "@avazal/schema/chat-operation-result";
import {
  and,
  desc,
  eq,
  exists,
  gt,
  inArray,
  isNotNull,
  isNull,
  lt,
  notExists,
  or,
  sql,
} from "drizzle-orm";
import { Clock, Context, Duration, Effect, Layer, Schema } from "effect";
import { ChatJobs } from "./chat-jobs";

const EVENTS_KEPT = Duration.days(7);
const DELIVERIES_KEPT = Duration.hours(25);
const ACTIVE_WITHIN = Duration.days(1);
const RECONCILE_LIMIT = 100;
const RECONCILE_CANDIDATES = 500;
export const THROTTLED_RECONCILES_PER_WORKSPACE = 2;
const BUDGET_BACKED_UP_AFTER = Duration.minutes(2);
const CONNECTING_STALE_AFTER = Duration.minutes(2);
const BACKFILL_STALE_AFTER = Duration.minutes(5);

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
    const { registered, forProvider } = yield* ChatProviders;
    const throttled = new Set<string>(
      yield* Effect.filter(registered, (provider) =>
        forProvider(provider).pipe(
          Effect.map((found) => found.historyThrottled),
          Effect.orElseSucceed(() => false)
        )
      )
    );

    const prune = (now: number) =>
      Effect.promise(async () => {
        const operations = await db
          .delete(chatOperation)
          .where(
            lt(chatOperation.createdAt, new Date(now - OPERATION_RETENTION_MS))
          )
          .returning({ id: chatOperation.operationId });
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
          operations: operations.length,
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
            provider: chatWorkspace.provider,
            externalId: chatWorkspace.externalId,
          })
          .from(chatConversation)
          .innerJoin(
            chatWorkspace,
            eq(chatWorkspace.id, chatConversation.workspaceId)
          )
          .where(
            and(
              eq(chatWorkspace.status, "live"),
              inArray(chatWorkspace.provider, [...registered]),
              gt(chatConversation.latestMessageAt, before(now, ACTIVE_WITHIN)),
              or(
                chatConversation.importEnabled,
                eq(chatWorkspace.importMode, "all")
              )
            )
          )
          .orderBy(desc(chatConversation.latestMessageAt))
          .limit(RECONCILE_CANDIDATES)
      );

    const backedUp = (now: number) =>
      Effect.promise(() =>
        db
          .selectDistinct({
            provider: chatRateBudget.provider,
            externalId: chatRateBudget.workspaceExternalId,
          })
          .from(chatRateBudget)
          .where(
            gt(
              chatRateBudget.nextAt,
              new Date(now + Duration.toMillis(BUDGET_BACKED_UP_AFTER))
            )
          )
      ).pipe(
        Effect.map(
          (rows) =>
            new Set(rows.map((row) => `${row.provider}:${row.externalId}`))
        )
      );

    const reconcilable = (now: number) =>
      Effect.gen(function* () {
        const candidates = yield* active(now);
        const busy = yield* backedUp(now);
        const taken = new Map<string, number>();
        const kept = candidates.filter((row) => {
          if (!throttled.has(row.provider)) {
            return true;
          }
          const count = taken.get(row.workspaceId) ?? 0;
          if (
            count >= THROTTLED_RECONCILES_PER_WORKSPACE ||
            busy.has(`${row.provider}:${row.externalId}`)
          ) {
            return false;
          }
          taken.set(row.workspaceId, count + 1);
          return true;
        });
        return kept.slice(0, RECONCILE_LIMIT);
      });

    const stuckConnecting = (now: number) =>
      Effect.promise(() =>
        db
          .select({ id: chatWorkspace.id })
          .from(chatWorkspace)
          .where(
            and(
              eq(chatWorkspace.status, "connecting"),
              inArray(chatWorkspace.provider, [...registered]),
              lt(chatWorkspace.updatedAt, before(now, CONNECTING_STALE_AFTER))
            )
          )
      );

    const stalledBackfills = (now: number) =>
      Effect.promise(() =>
        db
          .select({ id: chatWorkspace.id })
          .from(chatWorkspace)
          .where(
            and(
              eq(chatWorkspace.status, "live"),
              inArray(chatWorkspace.provider, [...registered]),
              exists(
                db
                  .select({ one: sql`1` })
                  .from(chatConversation)
                  .leftJoin(
                    chatSyncState,
                    and(
                      eq(
                        chatSyncState.workspaceId,
                        chatConversation.workspaceId
                      ),
                      eq(
                        chatSyncState.resource,
                        sql`'conversation:' || ${chatConversation.id}`
                      )
                    )
                  )
                  .where(
                    and(
                      eq(chatConversation.workspaceId, chatWorkspace.id),
                      isNull(chatSyncState.backfillCompletedAt)
                    )
                  )
              ),
              notExists(
                db
                  .select({ one: sql`1` })
                  .from(chatSyncState)
                  .where(
                    and(
                      eq(chatSyncState.workspaceId, chatWorkspace.id),
                      gt(
                        chatSyncState.backfillProgressAt,
                        before(now, BACKFILL_STALE_AFTER)
                      )
                    )
                  )
              )
            )
          )
      );

    const enqueueAll = (batch: readonly ChatJob[]) =>
      Effect.forEach(
        batch,
        (job) => jobs.enqueue(job).pipe(Effect.ignoreLogged),
        { discard: true }
      );

    const sweep = () =>
      Effect.gen(function* () {
        const now = yield* Clock.currentTimeMillis;
        const pruned = yield* prune(now);
        const conversations = yield* reconcilable(now);
        const connecting = yield* stuckConnecting(now);
        const stalled = yield* stalledBackfills(now);
        yield* enqueueAll([
          ...stalled.map(
            (row): ChatJob => ({
              _tag: "ChatBackfill",
              workspaceId: toWorkspaceId(row.id),
            })
          ),
          ...connecting.map(
            (row): ChatJob => ({
              _tag: "ChatWorkspaceSync",
              workspaceId: toWorkspaceId(row.id),
            })
          ),
          ...conversations.map(
            (row): ChatJob => ({
              _tag: "ChatReconcile",
              workspaceId: toWorkspaceId(row.workspaceId),
              conversationId: toConversationId(row.conversationId),
            })
          ),
        ]);
        yield* Effect.logInfo("chat sweep done").pipe(
          Effect.annotateLogs({
            ...pruned,
            reconciles: conversations.length,
            resumed: connecting.length,
            backfills: stalled.length,
          })
        );
      }).pipe(Effect.withSpan("Sweep.sweep"));

    return Sweep.of({ sweep });
  })
);
