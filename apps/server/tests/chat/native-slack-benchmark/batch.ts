import { Database } from "@avazal/db/client";
import { nativeSlackInbox } from "@avazal/db/schema";
import { SlackFake } from "@avazal/fakes/slack/slack-fake";
import { eventually } from "@avazal/testing/eventually";
import { and, eq, inArray, sql } from "drizzle-orm";
import { Clock, Effect, Layer } from "effect";
import { makeNativeSlackInboxRecovery } from "../../../src/chat/native-slack-inbox-recovery";
import { NativeSlackInboxStore } from "../../../src/repositories/native-slack-inbox-store";
import { SLACK } from "../chat-write-harness";
import { signedDelivery } from "../native-slack-inbox-harness";
import { percentiles, resetSql, sqlTotals, timed } from "./measure";
import { makeWorker } from "./runner";
import { NO_MATCH_CHANNEL, RULES, type seedWorld } from "./world";

type World = Effect.Effect.Success<typeof seedWorld>;
type Kind = "no-match" | "forward" | "model" | "recovery";

const requireCount = (label: string, actual: number, expected: number) => {
  if (actual !== expected) {
    throw new Error(`${label}: expected ${expected}, got ${actual}`);
  }
};

export const makeBatch = Effect.gen(function* () {
  const db = yield* Database;
  const fake = yield* SlackFake;
  const inbox = yield* NativeSlackInboxStore;
  const sweep = yield* makeNativeSlackInboxRecovery;
  const worker = makeWorker();
  let sequence = 0;

  const measure = <A, E, R>(phase: Effect.Effect<A, E, R>) =>
    Effect.gen(function* () {
      yield* resetSql(db);
      const outcome = yield* timed(phase);
      return { ...outcome, sql: yield* sqlTotals(db) };
    });

  return (world: World, kind: Kind, size: number, replayCount = 0) =>
    Effect.gen(function* () {
      worker.runs.clear();
      const modelBefore = worker.calls.model;
      const startedAt = new Date(yield* Clock.currentTimeMillis);
      const requests = yield* Effect.forEach(Array.from({ length: size }), () =>
        Effect.gen(function* () {
          sequence += 1;
          const posted = yield* fake.post({
            channel: kind === "no-match" ? NO_MATCH_CHANNEL : SLACK.general,
            user: SLACK.bob,
            text: `Checkout incident ${sequence}: payments stalled after the release.`,
          });
          return {
            id: posted.envelope.event_id,
            deliver: yield* signedDelivery(JSON.stringify(posted.envelope)),
          };
        })
      );
      const accepts = ({ deliver }: (typeof requests)[number]) =>
        timed(deliver).pipe(
          Effect.map(({ ms, value }) => {
            requireCount("signed webhook status", value.status, 200);
            return ms;
          })
        );
      const totals = (work: Effect.Effect<readonly number[], never, never>) =>
        measure(work).pipe(
          Effect.map(({ value, ms, sql: stats }) => ({
            latencyMs: percentiles(value),
            wallMs: ms,
            sql: stats,
          }))
        );
      const intake = yield* totals(
        Effect.forEach(requests, accepts, { concurrency: "unbounded" })
      );
      const identities = and(
        eq(nativeSlackInbox.workspaceId, world.workspaceId),
        inArray(
          nativeSlackInbox.deliveryId,
          requests.map(({ id }) => id)
        )
      );
      const entries = Effect.promise(() =>
        db.select().from(nativeSlackInbox).where(identities)
      );

      const pending = yield* entries;
      requireCount("durable inbox rows", pending.length, size);
      requireCount(
        "pending inbox payloads",
        pending.filter(({ payload }) => payload !== null).length,
        size
      );
      if (kind === "recovery") {
        requireCount("abandoned leases", (yield* inbox.claim()).length, size);
        yield* sweep;
        requireCount(
          "still leased",
          (yield* entries).filter(({ payload }) => payload !== null).length,
          size
        );
        yield* Effect.promise(() =>
          db
            .update(nativeSlackInbox)
            .set({ availableAt: new Date(0) })
            .where(identities)
        );
      }

      const admission = yield* measure(sweep);
      requireCount(
        "remaining pending inbox rows",
        (yield* entries).filter(({ payload }) => payload !== null).length,
        0
      );
      const runCount = kind === "no-match" ? 0 : RULES * size;
      const readRuns = Effect.promise(() =>
        db.execute<{
          total: number;
          done: number;
          delivered: number;
          released: number;
          users: number;
        }>(sql`
        select count(*)::int as total,
          count(*) filter (where state = 'done')::int as done,
          count(*) filter (where native_progress->'delivery'->>'_tag' = 'Delivered')::int as delivered,
          count(*) filter (where lease_owner is null)::int as released,
          count(distinct requester_user_id)::int as users
        from agent_runs as bench_probe where created_at >= ${startedAt.toISOString()}
      `)
      ).pipe(Effect.map(({ rows }) => rows[0]));
      requireCount(
        "native run admissions",
        (yield* readRuns)?.total ?? -1,
        runCount
      );

      const priorPosts = (yield* fake.requests()).filter(
        ({ method }) => method === "chat.postMessage"
      ).length;
      const delivery =
        runCount === 0
          ? null
          : yield* measure(
              Effect.scoped(
                Layer.build(worker.watcher).pipe(
                  Effect.zipRight(
                    eventually(
                      readRuns,
                      (row) =>
                        row?.released === runCount && row.done === runCount,
                      60_000
                    )
                  )
                )
              )
            );
      if (delivery !== null) {
        requireCount(
          "durable delivery receipts",
          delivery.value?.delivered ?? -1,
          runCount
        );
        requireCount(
          "unique native owners",
          delivery.value?.users ?? -1,
          RULES
        );
      }
      const modelCalls = worker.calls.model - modelBefore;
      requireCount("model calls", modelCalls, kind === "model" ? runCount : 0);
      requireCount(
        "fake Slack posts",
        (yield* fake.requests()).filter(
          ({ method }) => method === "chat.postMessage"
        ).length - priorPosts,
        runCount
      );

      const replay = yield* totals(
        Effect.forEach(
          Array.from({ length: replayCount }, () => requests).flat(),
          accepts,
          { concurrency: "unbounded" }
        )
      );
      requireCount(
        "replay reopened inbox rows",
        (yield* entries).filter(({ payload }) => payload !== null).length,
        0
      );
      requireCount(
        "replay has no extra runs",
        (yield* readRuns)?.total ?? -1,
        runCount
      );
      const timings = [...worker.runs.values()];
      requireCount("observed run steps", timings.length, runCount);
      return {
        kind,
        intake,
        replay,
        runCount,
        modelCalls,
        admission: { wallMs: admission.ms, sql: admission.sql },
        delivery:
          delivery === null
            ? null
            : {
                wallMs: delivery.ms,
                sql: delivery.sql,
                queueLagMs: percentiles(timings.map(({ queueMs }) => queueMs)),
                eventToTerminalMs: percentiles(
                  timings.flatMap(({ ageMs }) =>
                    ageMs === undefined ? [] : [ageMs]
                  )
                ),
              },
      };
    });
});
