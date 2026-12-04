import { describe, expect, test } from "bun:test";
import { Effect, Ref, TestClock, TestContext } from "effect";
import type { BacklogLease } from "../src/backlog/backlog-store";
import { makeTriggerBacklog } from "../src/backlog/trigger-backlog";

const HOUR = 3_600_000;
const NOW = 48 * HOUR;

const sweep = (pending: readonly string[]) =>
  Effect.gen(function* () {
    yield* TestClock.setTime(NOW);
    const sent = yield* Ref.make<readonly string[]>([]);
    const claims = yield* Ref.make<readonly BacklogLease[]>([]);
    const marks = yield* Ref.make<readonly (BacklogLease | undefined)[]>([]);
    const windows = yield* Ref.make<readonly (readonly [Date, Date])[]>([]);
    const backlog = makeTriggerBacklog<string, never>(
      { enqueue: (jobs) => Ref.update(sent, (all) => [...all, ...jobs]) },
      {
        unqueued: (window, _limit, lease) =>
          Ref.update(windows, (all) => [
            ...all,
            [window.from, window.to] as const,
          ]).pipe(
            Effect.zipRight(Ref.update(claims, (all) => [...all, lease])),
            Effect.as(pending)
          ),
        queued: (_jobs, lease) => Ref.update(marks, (all) => [...all, lease]),
      }
    );
    const count = yield* backlog.requeue;
    return {
      count,
      sent: yield* Ref.get(sent),
      claims: yield* Ref.get(claims),
      marks: yield* Ref.get(marks),
      windows: yield* Ref.get(windows),
    };
  }).pipe(Effect.provide(TestContext.TestContext), Effect.runPromise);

describe("trigger backlog sweeper", () => {
  test("sends what it claimed and marks it under the same lease", async () => {
    const { count, sent, claims, marks } = await sweep(["a", "b"]);
    expect(count).toBe(2);
    expect(sent).toEqual(["a", "b"]);
    expect(claims).toHaveLength(1);
    expect(marks).toEqual(claims);
    expect(claims[0]?.until.getTime()).toBe(NOW + 120_000);
  });

  test("sweeps the last day, leaving two minutes of grace", async () => {
    const { windows } = await sweep([]);
    expect(windows).toEqual([
      [new Date(NOW - 24 * HOUR), new Date(NOW - 120_000)],
    ]);
  });

  test("an empty sweep sends and marks nothing", async () => {
    const { count, sent, marks } = await sweep([]);
    expect(count).toBe(0);
    expect(sent).toEqual([]);
    expect(marks).toEqual([]);
  });

  test("each sweep takes a fresh lease token", async () => {
    const [first, second] = await Promise.all([sweep(["a"]), sweep(["a"])]);
    expect(first.claims[0]?.token).not.toBe(second.claims[0]?.token);
  });
});
