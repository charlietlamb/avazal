import { describe, expect, test } from "bun:test";
import { RunSettled, type Settled } from "@avazal/agents/ports/run-settled";
import type { RunRow } from "@avazal/agents/repositories/run-rows";
import { type AmbientJob, RouteRun } from "@avazal/ambient/domain/jobs";
import { AmbientQueue } from "@avazal/ambient/ports/ambient-queue";
import { JobQueueError } from "@avazal/jobs";
import { Effect, Exit, Layer, Schema } from "effect";
import {
  RequesterNoticeOnSettled,
  RoutesOnSettled,
  RoutesOnSettledLive,
  RunSettledLive,
  TrackingOnSettled,
} from "../../src/agents/run-settled";

const run: RunRow = {
  id: "arun_settled",
  organizationId: "org_settled",
  requesterUserId: "user_settled",
  connectionId: null,
  access: "key",
  triggerId: null,
  harness: "fake",
  title: "Check the readme",
  target: null,
  state: "done",
  externalId: null,
  externalUrl: null,
  source: { _tag: "Direct" },
  bound: false,
  reply: null,
  cursor: null,
  lastSeq: 3,
  watch: true,
  preapproved: null,
  places: null,
  reads: null,
  routes: null,
  leaseOwner: null,
  leaseUntil: null,
  createdAt: new Date(0),
  updatedAt: new Date(0),
};

const settled: Settled = { run, outcome: "finished", seq: 3 };

const settleWith = (
  tracking: Effect.Effect<void>,
  requesterNotice: Effect.Effect<void>,
  routes: Effect.Effect<void>
) =>
  Effect.flatMap(RunSettled, (port) => port.settled(settled)).pipe(
    Effect.provide(
      RunSettledLive.pipe(
        Layer.provide(
          Layer.mergeAll(
            Layer.succeed(TrackingOnSettled, { settled: () => tracking }),
            Layer.succeed(RequesterNoticeOnSettled, {
              settled: () => requesterNotice,
            }),
            Layer.succeed(RoutesOnSettled, { settled: () => routes })
          )
        )
      )
    )
  );

describe("RunSettledLive", () => {
  test("RS-06: a dying observer is contained and later observers still run", async () => {
    const calls: string[] = [];
    const record = (name: string) => Effect.sync(() => calls.push(name));
    await Effect.runPromise(
      settleWith(
        Effect.zipRight(record("tracking"), Effect.die(new Error("boom"))),
        record("requester-notice"),
        record("routes")
      )
    );
    expect(calls).toEqual(["tracking", "requester-notice", "routes"]);
  });

  test("RS-06: every observer runs in order when none fail", async () => {
    const calls: string[] = [];
    const record = (name: string) => Effect.sync(() => calls.push(name));
    await Effect.runPromise(
      settleWith(
        record("tracking"),
        record("requester-notice"),
        record("routes")
      )
    );
    expect(calls).toEqual(["tracking", "requester-notice", "routes"]);
  });

  test("RS-06: a refused route enqueue dies inside routes and tracking and the notice still ran", async () => {
    const calls: string[] = [];
    const record = (name: string) => Effect.sync(() => calls.push(name));
    const refusing = Layer.succeed(AmbientQueue, {
      enqueue: () =>
        Effect.fail(new JobQueueError({ reason: "queue down", cause: null })),
    });
    const routes = Effect.flatMap(RoutesOnSettled, (observer) =>
      observer.settled({ ...settled, run: { ...run, triggerId: "trg_a" } })
    ).pipe(Effect.provide(RoutesOnSettledLive.pipe(Layer.provide(refusing))));
    await Effect.runPromise(
      settleWith(record("tracking"), record("requester-notice"), routes)
    );
    expect(calls).toEqual(["tracking", "requester-notice"]);
    expect(Exit.isFailure(await Effect.runPromiseExit(routes))).toBe(true);
  });

  test("RS-06: a middle observer that dies does not stop the last", async () => {
    const calls: string[] = [];
    await Effect.runPromise(
      settleWith(
        Effect.void,
        Effect.die(new Error("boom")),
        Effect.sync(() => calls.push("routes"))
      )
    );
    expect(calls).toEqual(["routes"]);
  });
});

const routedBy = (input: Settled) =>
  Effect.gen(function* () {
    const jobs: AmbientJob[] = [];
    const recording = Layer.succeed(AmbientQueue, {
      enqueue: (batch) => Effect.sync(() => jobs.push(...batch)),
    });
    yield* Effect.flatMap(RoutesOnSettled, (observer) =>
      observer.settled(input)
    ).pipe(Effect.provide(RoutesOnSettledLive.pipe(Layer.provide(recording))));
    return jobs;
  });

describe("RoutesOnSettledLive", () => {
  const triggered = { ...run, triggerId: "trg_routes" };

  test("a finished trigger run queues one RouteRun for its settled sequence", async () => {
    expect(
      await Effect.runPromise(routedBy({ ...settled, run: triggered }))
    ).toEqual([
      Schema.decodeSync(RouteRun)({
        _tag: "RouteRun",
        organizationId: "org_settled",
        runId: "arun_settled",
        seq: 3,
      }),
    ]);
  });

  test("a person's run queues nothing", async () => {
    expect(await Effect.runPromise(routedBy(settled))).toEqual([]);
  });

  test("a trigger run that failed or asks queues nothing", async () => {
    for (const outcome of ["failed", "asks"] as const) {
      expect(
        await Effect.runPromise(routedBy({ run: triggered, outcome, seq: 3 }))
      ).toEqual([]);
    }
  });
});
