import { expect } from "bun:test";
import { AgentRunId } from "@avazal/schema/agents/runs/ids";
import { it } from "@avazal/testing/effect-test";
import {
  Effect,
  Either,
  Exit,
  Fiber,
  Option,
  Schema,
  TestClock,
  TestContext,
} from "effect";
import { TriggerTry } from "../src/services/dispatch/trigger-try";
import { Triggers } from "../src/services/triggers";
import {
  claimNative,
  nativeStep,
  WORKER_LEASE,
} from "./support/native-slack-worker";
import {
  fixtureFor,
  NativeTestLive,
  progressOf,
  rawRuns,
  runRow,
} from "./support/native-slack-world";

const queuedMessage = Effect.fn("NativeSlackTest.queuedMessage")(function* (
  slug: string
) {
  const fixture = yield* fixtureFor(slug);
  const target = yield* fixture.save;
  yield* fixture.post;
  yield* fixture.fire(target);
  const [row] = yield* rawRuns(target);
  if (row === undefined) {
    return yield* Effect.die(new Error("Expected a queued native run"));
  }
  return {
    ...fixture,
    target,
    runId: Schema.decodeUnknownSync(AgentRunId)(row.id),
  };
});

it.live(NativeTestLive)("native Slack delivery", (it) => {
  for (const reason of [
    "rule_changed",
    "access_revoked",
    "destination_changed",
    "model_unavailable",
  ] as const) {
    it.effect(`blocks sending on ${reason}`, () =>
      Effect.gen(function* () {
        const { fake, owner, target, draft, runId } =
          yield* queuedMessage(reason);
        if (reason === "model_unavailable") {
          fake.resolvedModel = "fake-unpinned-model";
        } else {
          expect(yield* nativeStep(runId)).toBe("continue");
          if (reason === "rule_changed") {
            const rules = yield* Triggers;
            yield* rules.update(owner, target.id, {
              ...draft,
              prompt: "Edited after the decision.",
            });
          } else if (reason === "access_revoked") {
            fake.readAllowed = false;
          } else {
            fake.destination = "changed";
          }
        }
        expect(yield* nativeStep(runId)).toBe("continue");
        expect(yield* nativeStep(runId)).toBe("done");
        const blocked = yield* runRow(runId);
        expect(blocked.state).toBe("failed");
        expect(progressOf(blocked.nativeProgress)).toMatchObject({
          attempts: 0,
          delivery: { _tag: "Blocked", reason },
        });
        expect(fake.modelCalls).toHaveLength(1);
        expect(fake.sends).toEqual([]);
        if (reason === "model_unavailable") {
          expect(blocked.nativeResult).toBeNull();
          expect(blocked.model).toBeNull();
        }
      }).pipe(Effect.provide(TestContext.TestContext))
    );
  }

  it.effect(
    "a throttled send is not claimable before its retry deadline and reuses the saved decision and send key",
    () =>
      Effect.gen(function* () {
        const { fake, runId } = yield* queuedMessage("throttle");
        fake.sendOutcomes.push({ _tag: "Throttled", retryAfterMs: 5000 });
        expect(yield* nativeStep(runId)).toBe("continue");
        expect(yield* nativeStep(runId)).toBe("wait");
        const waiting = yield* runRow(runId);
        expect(progressOf(waiting.nativeProgress)).toMatchObject({
          attempts: 1,
          delivery: {
            _tag: "RetryableFailure",
            reason: "throttled",
            nextAttemptAt: new Date("2026-12-02T10:00:06Z"),
          },
        });
        yield* TestClock.adjust("4999 millis");
        expect(
          Option.isNone(yield* claimNative(runId, "native-test-retry-worker"))
        ).toBe(true);
        yield* TestClock.adjust("2 millis");
        expect(yield* nativeStep(runId, "native-test-retry-worker")).toBe(
          "continue"
        );
        expect(yield* nativeStep(runId)).toBe("done");
        const settled = yield* runRow(runId);
        expect(settled.state).toBe("done");
        expect(progressOf(settled.nativeProgress)).toMatchObject({
          attempts: 2,
          delivery: { _tag: "Delivered" },
        });
        expect(fake.evidenceReads).toHaveLength(1);
        expect(fake.modelCalls).toHaveLength(1);
        expect(fake.sends.map(({ key }) => key)).toEqual([runId, runId]);
      }).pipe(Effect.provide(TestContext.TestContext))
  );

  it.effect(
    "replays an interrupted send as uncertain without any second DM",
    () =>
      Effect.gen(function* () {
        const { owner, fake, target, fire, runId } =
          yield* queuedMessage("uncertain");
        fake.sendOutcomes.push("interrupt");
        expect(yield* nativeStep(runId)).toBe("continue");
        const worker = yield* Effect.fork(nativeStep(runId));
        expect(Exit.isInterrupted(yield* Fiber.await(worker))).toBe(true);
        const interrupted = yield* runRow(runId);
        expect(progressOf(interrupted.nativeProgress)).toMatchObject({
          attempts: 1,
          delivery: { _tag: "Sending" },
        });

        yield* TestClock.adjust(WORKER_LEASE);
        yield* TestClock.adjust("1 millis");
        expect(yield* nativeStep(runId, "native-test-recovery-worker")).toBe(
          "continue"
        );
        expect(yield* nativeStep(runId)).toBe("done");
        yield* fire(target);
        const tries = yield* TriggerTry;
        const retry = yield* Effect.either(tries.retry(owner, runId));
        expect(Option.getOrThrow(Either.getLeft(retry))._tag).toBe("Forbidden");
        expect(yield* rawRuns(target)).toHaveLength(1);
        const settled = yield* runRow(runId);
        expect(settled.state).toBe("failed");
        expect(progressOf(settled.nativeProgress)).toMatchObject({
          attempts: 1,
          delivery: { _tag: "Uncertain", reason: "send_unconfirmed" },
        });
        expect(fake.modelCalls).toHaveLength(1);
        expect(fake.sends.map(({ key }) => key)).toEqual([runId]);
      }).pipe(Effect.provide(TestContext.TestContext))
  );
});
