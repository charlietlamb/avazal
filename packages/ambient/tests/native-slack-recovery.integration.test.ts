import { expect } from "bun:test";
import { RunReplies } from "@avazal/agents/ports/run-replies";
import { RunWake } from "@avazal/agents/services/run-wake";
import { RunWatcherLive } from "@avazal/agents/services/run-watcher";
import { Database } from "@avazal/db/client";
import { trigger } from "@avazal/db/schema";
import { AgentRunId } from "@avazal/schema/agents/runs/ids";
import { it } from "@avazal/testing/effect-test";
import { eq, sql } from "drizzle-orm";
import {
  Deferred,
  Effect,
  Fiber,
  Layer,
  Schema,
  TestClock,
  TestContext,
} from "effect";
import { sendAt } from "../src/domain/triggers/schedule";
import { AmbientQueue } from "../src/ports/ambient-queue";
import { TriggerStore } from "../src/repositories/trigger-store";
import {
  TriggerDispatch,
  TriggerDispatchRuns,
} from "../src/services/dispatch/trigger-dispatch";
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

  it.effect(
    "does not consume a due slot when native admission is switched off after precheck",
    () =>
      Effect.gen(function* () {
        const { save, post, fake } = yield* fixtureFor(
          "late-feature-off",
          "schedule"
        );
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
        const dispatch = yield* TriggerDispatch;
        const refused = yield* tick.pipe(
          Effect.provideService(TriggerDispatch, {
            fire: (...args) =>
              Effect.sync(() => {
                fake.enabled = false;
              }).pipe(
                Effect.zipRight(dispatch.fire(...args)),
                Effect.ensuring(
                  Effect.sync(() => {
                    fake.enabled = true;
                  })
                )
              ),
          })
        );
        expect(refused).toBe(0);
        const [due] = yield* Effect.promise(() =>
          db
            .select({ slot: trigger.nextRunAt })
            .from(trigger)
            .where(eq(trigger.id, rule.id))
        );
        expect(due?.slot).toEqual(slot);
        expect(yield* rawRuns(rule)).toEqual([]);
        expect(fake.modelCalls).toEqual([]);
        expect(fake.sends).toEqual([]);

        yield* TestClock.adjust("121 seconds");
        expect(yield* tick).toBe(1);
        expect(yield* tick).toBe(0);
        expect(yield* rawRuns(rule)).toMatchObject([{ state: "queued" }]);
      }).pipe(Effect.provide(TestContext.TestContext))
  );

  for (const alreadyAdmitted of [false, true]) {
    it.effect(
      `keeps the current same-slot revision when the old run was ${alreadyAdmitted ? "admitted" : "in flight"}`,
      () =>
        Effect.gen(function* () {
          const { save, post, fake } = yield* fixtureFor(
            `same-slot-${alreadyAdmitted}`,
            "schedule"
          );
          const rule = yield* save;
          yield* post;
          const slot = new Date("2026-12-02T10:00:02Z");
          yield* TestClock.setTime(sendAt(rule.id, slot));
          const db = yield* Database;
          const store = yield* TriggerStore;
          yield* Effect.promise(() =>
            db
              .update(trigger)
              .set({ nextRunAt: slot })
              .where(eq(trigger.id, rule.id))
          );

          const loaded = yield* Deferred.make<void>();
          const resume = yield* Deferred.make<void>();
          const oldTick = alreadyAdmitted
            ? yield* tick.pipe(Effect.as(null))
            : yield* tick.pipe(
                Effect.provide(
                  TriggerDispatchRuns.pipe(
                    Layer.provide(
                      Layer.succeed(TriggerStore, {
                        ...store,
                        load: (id) =>
                          store.load(id).pipe(
                            Effect.tap(() =>
                              Deferred.succeed(loaded, undefined)
                            ),
                            Effect.tap(() => Deferred.await(resume))
                          ),
                      })
                    )
                  )
                ),
                Effect.fork
              );
          if (oldTick !== null) {
            yield* Deferred.await(loaded);
          }
          yield* Effect.promise(() =>
            db
              .update(trigger)
              .set({
                nextRunAt: slot,
                leaseUntil: null,
                revision: sql`${trigger.revision} + 1`,
              })
              .where(eq(trigger.id, rule.id))
          );
          if (oldTick === null) {
            const [old] = yield* rawRuns(rule);
            const oldId = Schema.decodeUnknownSync(AgentRunId)(old?.id);
            expect(yield* tick).toBe(0);
            expect(yield* nativeStep(oldId)).toBe("continue");
            expect(yield* nativeStep(oldId)).toBe("done");
            yield* TestClock.adjust("121 seconds");
            expect(fake.modelCalls).toEqual([]);
            expect(fake.sends).toEqual([]);
          } else {
            yield* Deferred.succeed(resume, undefined);
            yield* Fiber.join(oldTick);
            expect(yield* rawRuns(rule)).toEqual([]);
          }
          expect(yield* tick).toBe(1);
          expect(yield* tick).toBe(0);
          const rows = yield* rawRuns(rule);
          const queued = rows.filter(({ state }) => state === "queued");
          expect(queued).toHaveLength(1);
          expect(
            (yield* runRow(queued[0]?.id ?? "")).nativeInput
          ).toMatchObject({
            ruleRevision: 2,
            event: { _tag: "ScheduleWindow", occurredAt: slot },
          });
        }).pipe(Effect.provide(TestContext.TestContext))
    );
  }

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
