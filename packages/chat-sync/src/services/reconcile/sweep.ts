import type { ChatJob } from "@avazal/chat/domain/jobs";
import { ChatProviders } from "@avazal/chat/ports/chat-provider";
import { ChatBotGrants } from "@avazal/chat/repositories/accounts/chat-bot-grants";
import { toConversationId, toWorkspaceId } from "@avazal/schema/chat/ids";
import { Clock, Context, Duration, Effect, Layer } from "effect";
import { ChatJobs } from "../chat-jobs";
import { budgetKey, SweepStore } from "./sweep-store";

const RECONCILE_LIMIT = 100;
export const THROTTLED_RECONCILES_PER_WORKSPACE = 2;
const SWEEP_EVERY = Duration.minutes(5);
const PRUNE_EVERY = Duration.hours(1);

export const pruneDue = (now: number) =>
  now % Duration.toMillis(PRUNE_EVERY) < Duration.toMillis(SWEEP_EVERY);

export interface SweepShape {
  readonly sweep: () => Effect.Effect<void>;
}

export class Sweep extends Context.Tag("@avazal/chat-sync/Sweep")<
  Sweep,
  SweepShape
>() {}

export const SweepLive = Layer.effect(
  Sweep,
  Effect.gen(function* () {
    const store = yield* SweepStore;
    const jobs = yield* ChatJobs;
    const { registered, forProvider } = yield* ChatProviders;
    const grants = yield* ChatBotGrants;
    const throttled = yield* Effect.filter(registered, (provider) =>
      forProvider(provider).pipe(
        Effect.map((found) => found.historyThrottled),
        Effect.orElseSucceed(() => false)
      )
    );

    const providers = [...registered];

    const prune = (now: number) =>
      pruneDue(now)
        ? store
            .prune(now)
            .pipe(
              Effect.catchAll((error) =>
                Effect.logWarning("chat sweep prune failed", error.cause).pipe(
                  Effect.as({})
                )
              )
            )
        : Effect.succeed({});

    const reconcilable = (now: number) =>
      Effect.gen(function* () {
        const candidates = yield* store.active(now, providers);
        const busy = yield* store.backedUp(now);
        const taken = new Map<string, number>();
        const kept = candidates.filter((row) => {
          if (!throttled.includes(row.provider)) {
            return true;
          }
          const count = taken.get(row.workspaceId) ?? 0;
          if (
            count >= THROTTLED_RECONCILES_PER_WORKSPACE ||
            busy.has(budgetKey(row.provider, row.externalId))
          ) {
            return false;
          }
          taken.set(row.workspaceId, count + 1);
          return true;
        });
        return kept.slice(0, RECONCILE_LIMIT);
      });

    const enqueueAll = (batch: readonly ChatJob[]) =>
      Effect.forEach(
        batch,
        (job) => jobs.enqueue(job).pipe(Effect.ignoreLogged),
        { discard: true }
      );

    const sweep = () =>
      Effect.gen(function* () {
        const now = yield* Clock.currentTimeMillis;
        const conversations = yield* reconcilable(now);
        const connecting = yield* store.stuckConnecting(now, providers);
        const stalled = yield* store.stalledBackfills(
          now,
          providers,
          throttled
        );
        const dueDnd = yield* store.dueDnd(now, providers);
        const uninspected = yield* grants.uninspected();
        yield* enqueueAll([
          ...uninspected.map(
            (authAccountId): ChatJob => ({
              _tag: "ChatBotInspect",
              authAccountId,
            })
          ),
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
          ...dueDnd.map(
            ({ id }): ChatJob => ({
              _tag: "ChatPollPresence",
              workspaceId: toWorkspaceId(id),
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
        const pruned = yield* prune(now);
        yield* Effect.logInfo("chat sweep done").pipe(
          Effect.annotateLogs({
            ...pruned,
            reconciles: conversations.length,
            resumed: connecting.length,
            backfills: stalled.length,
            dndRefreshes: dueDnd.length,
          })
        );
      }).pipe(Effect.withSpan("Sweep.sweep"));

    return Sweep.of({ sweep });
  })
);
