import { expect } from "bun:test";
import { RunReplies } from "@avazal/agents/ports/run-replies";
import { RunWake } from "@avazal/agents/services/run-wake";
import { RunWatcherLive } from "@avazal/agents/services/run-watcher";
import { Database } from "@avazal/db/client";
import { trigger } from "@avazal/db/schema";
import { AgentRunId } from "@avazal/schema/agents/runs/ids";
import { it } from "@avazal/testing/effect-test";
import { eq } from "drizzle-orm";
import {
  Deferred,
  Effect,
  Layer,
  Schema,
  TestClock,
  TestContext,
} from "effect";
import { sendAt } from "../src/domain/triggers/schedule";
import { AmbientQueue } from "../src/ports/ambient-queue";
import { AmbientNotices } from "../src/services/notices/notices";
import { TriggerBacklog } from "../src/services/trigger-backlog";
import {
  TriggerTicker,
  TriggerTickerLive,
} from "../src/services/trigger-ticker";
import { nativeStep } from "./support/native-slack-worker";
import {
  fixtureFor,
  NativeTestLive,
  progressOf,
  rawRuns,
  runRow,
} from "./support/native-slack-world";

const ticker = TriggerTickerLive.pipe(
  Layer.provide(
    Layer.mergeAll(
      Layer.mock(AmbientQueue, {
        enqueue: () =>
          Effect.dieMessage("Native schedule used the generic queue"),
      }),
      Layer.mock(AmbientNotices, { resend: Effect.succeed(0) }),
      Layer.mock(TriggerBacklog, { requeue: Effect.succeed(0) })
    )
  )
);

const tick = TriggerTicker.pipe(
  Effect.flatMap(({ tick }) => tick),
  Effect.provide(ticker)
);

it.live(NativeTestLive)("native Slack durable recovery", (it) => {
  it.effect(
    "admits a scheduled run without queueing and recovers with no wake",
    () =>
      Effect.gen(function* () {
        const { save, post, fake } = yield* fixtureFor("lost-wake", "schedule");
        const rule = yield* save;
        yield* post;
        const slot = new Date("2026-12-02T10:00:02Z");
        yield* TestClock.setTime(sendAt(rule.id, slot));
        const db = yield* Database;
        yield* Effect.promise(() =>
          db
            .update(trigger)
            .set({ nextRunAt: slot })
            .where(eq(trigger.id, rule.id))
        );
        const scanning = yield* Deferred.make<void>();
        const isolatedWatcher = RunWatcherLive.pipe(
          Layer.provide(
            Layer.merge(
              Layer.mock(RunReplies, {}),
              Layer.succeed(RunWake, {
                nudge: Effect.void,
                sleep: (until) =>
                  Deferred.succeed(scanning, undefined).pipe(
                    Effect.zipRight(
                      until._tag === "Some"
                        ? Effect.sleep(until.value)
                        : Effect.never
                    )
                  ),
              })
            )
          )
        );
        yield* Effect.gen(function* () {
          yield* Deferred.await(scanning);
          expect(yield* tick).toBe(1);
          expect(yield* tick).toBe(0);
          const admitted = yield* rawRuns(rule);
          expect(admitted).toHaveLength(1);
          expect(admitted[0]?.state).toBe("queued");
          expect(fake.modelCalls).toEqual([]);

          for (let i = 0; i < 4; i++) {
            yield* TestClock.adjust("30 seconds");
          }
          expect(yield* rawRuns(rule)).toMatchObject([{ state: "done" }]);
          expect(fake.modelCalls).toHaveLength(1);
          expect(fake.sends).toHaveLength(1);
        }).pipe(Effect.provide(isolatedWatcher));
      }).pipe(Effect.provide(TestContext.TestContext))
  );

  for (const reason of ["feature_off", "model_unavailable"] as const) {
    it.effect(
      `blocks a queued run with ${reason} before calling external executors`,
      () =>
        Effect.gen(function* () {
          const { save, fire, post, fake } = yield* fixtureFor(reason);
          const rule = yield* save;
          yield* post;
          yield* fire(rule);
          const [row] = yield* rawRuns(rule);
          const id = yield* Schema.decodeUnknown(AgentRunId)(row?.id);
          if (reason === "feature_off") {
            fake.enabled = false;
          } else {
            fake.modelAvailable = false;
          }
          expect(yield* nativeStep(id)).toBe("continue");
          expect(progressOf((yield* runRow(id)).nativeProgress)).toMatchObject({
            execution: { _tag: "ExecutionBlocked", reason },
            attempts: 0,
          });
          expect(fake.accessChecks).toBe(0);
          expect(fake.evidenceReads).toEqual([]);
          expect(fake.modelCalls).toEqual([]);
          expect(fake.sends).toEqual([]);
        }).pipe(Effect.provide(TestContext.TestContext))
    );
  }
});
