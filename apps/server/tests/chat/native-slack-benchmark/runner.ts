import { NativeRun } from "@avazal/agents/ports/native-run";
import { RunWatcherLive } from "@avazal/agents/services/run-watcher";
import { SlackNative } from "@avazal/ambient/ports/slack-native";
import { NativeSlackRunnerLive } from "@avazal/ambient/services/native/native-runner";
import { ChatPreferencesStoreLive } from "@avazal/chat/repositories/chat-preferences";
import { RateBudgets } from "@avazal/chat/repositories/rate-budgets";
import { ChatTokensLive } from "@avazal/chat-sync/services/connections/chat-tokens";
import type { Database } from "@avazal/db/client";
import { SlackFake } from "@avazal/fakes/slack/slack-fake";
import { SlackWireLive } from "@avazal/slack/transport/wire";
import { eventually } from "@avazal/testing/eventually";
import { sql } from "drizzle-orm";
import { Clock, Duration, Effect, Layer } from "effect";
import { makeNativeSlackProvider } from "../../../src/agents/native-slack-provider";
import { RULES } from "./world";

export const requireCount = (
  label: string,
  actual: number,
  expected: number
) => {
  if (actual !== expected) {
    throw new Error(`${label}: expected ${expected}, got ${actual}`);
  }
};

export const readRunCounts = (db: Database["Type"], startedAt: Date) =>
  Effect.promise(() =>
    db.execute<{
      total: number;
      done: number;
      failed: number;
      reasons: string[];
      delivered: number;
      released: number;
      users: number;
    }>(sql`
    select count(*)::int as total,
      count(*) filter (where state = 'done')::int as done,
      count(*) filter (where state = 'failed')::int as failed,
      array_remove(array_agg(distinct native_progress->'delivery'->>'reason'), null) as reasons,
      count(*) filter (where native_progress->'delivery'->>'_tag' = 'Delivered')::int as delivered,
      count(*) filter (where lease_owner is null)::int as released,
      count(distinct requester_user_id)::int as users
    from agent_runs as bench_probe where created_at >= ${startedAt.toISOString()}
  `)
  ).pipe(
    Effect.map(({ rows: [counts] }) => {
      if (counts === undefined) {
        throw new Error("Missing native run totals");
      }
      return counts;
    })
  );

export const makeWorker = () => {
  const calls = { model: 0 };
  const runs = new Map<string, { queueMs: number; ageMs?: number }>();
  const adapter = Layer.effect(
    SlackNative,
    Effect.gen(function* () {
      const provider = yield* makeNativeSlackProvider;
      return SlackNative.of({
        ...provider,
        modelAvailable: () => true,
        decide: (_owner, _input, evidence) =>
          Effect.sync(() => {
            calls.model += 1;
            return {
              _tag: "SlackResult",
              text: "Checkout is unavailable.",
              sources: evidence.map(({ source }) => source),
              resolvedModel: "benchmark-recorded-v1",
            };
          }),
      });
    })
  ).pipe(
    Layer.provide(
      Layer.mergeAll(
        ChatPreferencesStoreLive,
        ChatTokensLive,
        SlackWireLive.pipe(
          Layer.provide(
            Layer.succeed(RateBudgets, {
              reserve: () => Effect.succeed(Duration.zero),
              penalize: () => Effect.void,
            })
          )
        )
      )
    )
  );
  const observedRunner = Layer.effect(
    NativeRun,
    Effect.map(NativeRun, (native) =>
      NativeRun.of({
        step: (row, lease) =>
          Effect.gen(function* () {
            const input = row.nativeInput;
            if (
              input === null ||
              "_tag" in input ||
              input.event._tag !== "SlackMessage"
            ) {
              return yield* native.step(row, lease);
            }
            const existing = runs.get(row.id);
            const started = yield* Clock.currentTimeMillis;
            const sample = existing ?? {
              queueMs: started - row.createdAt.getTime(),
            };
            runs.set(row.id, sample);
            const next = yield* native.step(row, lease);
            if (next === "done") {
              sample.ageMs =
                (yield* Clock.currentTimeMillis) -
                input.event.occurredAt.getTime();
            }
            return next;
          }),
      })
    )
  ).pipe(Layer.provide(NativeSlackRunnerLive.pipe(Layer.provide(adapter))));
  const watcher = RunWatcherLive.pipe(Layer.provide(observedRunner));
  const drain = (
    readRuns: ReturnType<typeof readRunCounts>,
    expected: number
  ) =>
    Effect.gen(function* () {
      const fake = yield* SlackFake;
      const posts = Effect.map(
        fake.requests(),
        (requests) =>
          requests.filter(({ method }) => method === "chat.postMessage").length
      );
      const before = yield* posts;
      const result = yield* Effect.scoped(
        Layer.build(watcher).pipe(
          Effect.zipRight(
            eventually(
              readRuns,
              (row) =>
                row.released === expected && row.done + row.failed === expected,
              60_000
            )
          )
        )
      );
      requireCount(
        `durable delivery receipts (failed: ${result.failed}; reasons: ${result.reasons.join(", ")})`,
        result.delivered,
        expected
      );
      requireCount("unique native owners", result.users, RULES);
      requireCount("fake Slack posts", (yield* posts) - before, expected);
      requireCount("observed run steps", runs.size, expected);
      return [...runs.values()].map(({ queueMs, ageMs }) => {
        if (ageMs === undefined) {
          throw new Error("Missing terminal timestamp");
        }
        return { queueMs, ageMs };
      });
    });
  return { calls, runs, drain };
};
