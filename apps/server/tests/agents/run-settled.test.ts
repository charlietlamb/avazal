import { describe, expect, test } from "bun:test";
import { RunSettled, type Settled } from "@avazal/agents/ports/run-settled";
import type { RunRow } from "@avazal/agents/repositories/run-rows";
import { type AmbientJob, RouteRun } from "@avazal/ambient/domain/jobs";
import { AmbientQueue } from "@avazal/ambient/ports/ambient-queue";
import { TriggerBacklogStore } from "@avazal/ambient/repositories/trigger-backlog";
import { TriggerBacklogLive } from "@avazal/ambient/services/trigger-backlog";
import { JobQueueError } from "@avazal/jobs";
import { Effect, Exit, Layer, Logger, Schema } from "effect";
import {
  RequesterNoticeOnSettled,
  RoutesOnSettled,
  RoutesOnSettledLive,
  RunSettledLive,
  TrackingOnSettled,
} from "../../src/agents/run-settled";

const routesOver = (queue: Layer.Layer<AmbientQueue>) =>
  RoutesOnSettledLive.pipe(
    Layer.provide(TriggerBacklogLive),
    Layer.provide(
      Layer.merge(
        queue,
        Layer.mock(TriggerBacklogStore, { queued: () => Effect.void })
      )
    )
  );

const run: RunRow = {
  id: "arun_settled",
  organizationId: "org_settled",
  requesterUserId: "user_settled",
  connectionId: null,
  access: "key",
  triggerId: null,
  triggerCause: null,
  harness: "fake",
  executor: "connected",
  nativeInput: null,
  nativeProgress: null,
  nativeResult: null,
  model: null,
  modelFallback: null,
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
  outcome: null,
  deliveries: null,
  match: null,
  threadKey: null,
  captain: null,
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

const loggedBy = async (effect: Effect.Effect<void>) => {
  const lines: string[] = [];
  const capture = Logger.replace(
    Logger.defaultLogger,
    Logger.map(Logger.logfmtLogger, (line) => {
      lines.push(line);
    })
  );
  await Effect.runPromise(effect.pipe(Effect.provide(capture)));
  return lines.filter((line) => line.includes("run settled observer failed"));
};

describe("RunSettledLive", () => {
  test("RS-06: a dying observer is contained, logged once at ERROR, and later observers still run", async () => {
    const calls: string[] = [];
    const record = (name: string) => Effect.sync(() => calls.push(name));
    const failures = await loggedBy(
      settleWith(
        Effect.zipRight(record("tracking"), Effect.die(new Error("boom"))),
        record("requester-notice"),
        record("routes")
      )
    );
    expect(calls).toEqual(["tracking", "requester-notice", "routes"]);
    expect(failures).toHaveLength(1);
    expect(failures[0]).toContain("level=ERROR");
    expect(failures[0]).toContain("observer=tracking");
    expect(failures[0]).toContain("boom");
  });

  test("every observer runs in order when none fail", async () => {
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

  test("RS-06: a refused route enqueue dies inside routes, is logged once at ERROR, and tracking and the notice still ran", async () => {
    const calls: string[] = [];
    const record = (name: string) => Effect.sync(() => calls.push(name));
    const refusing = Layer.succeed(AmbientQueue, {
      enqueue: () =>
        Effect.fail(new JobQueueError({ reason: "queue down", cause: null })),
    });
    const routes = Effect.flatMap(RoutesOnSettled, (observer) =>
      observer.settled({ ...settled, run: { ...run, triggerId: "trg_a" } })
    ).pipe(Effect.provide(routesOver(refusing)));
    const failures = await loggedBy(
      settleWith(record("tracking"), record("requester-notice"), routes)
    );
    expect(calls).toEqual(["tracking", "requester-notice"]);
    expect(failures).toHaveLength(1);
    expect(failures[0]).toContain("level=ERROR");
    expect(failures[0]).toContain("observer=routes");
    expect(failures[0]).toContain("queue down");
    expect(Exit.isFailure(await Effect.runPromiseExit(routes))).toBe(true);
  });

  test("a middle observer that dies does not stop the last", async () => {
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

const routedBy = (input: Settled, failures = 0) =>
  Effect.gen(function* () {
    const jobs: AmbientJob[] = [];
    let refusals = failures;
    const recording = Layer.succeed(AmbientQueue, {
      enqueue: (batch) =>
        Effect.suspend(() => {
          if (refusals > 0) {
            refusals -= 1;
            return Effect.fail(
              new JobQueueError({ reason: "queue unavailable", cause: null })
            );
          }
          return Effect.sync(() => jobs.push(...batch));
        }),
    });
    yield* Effect.flatMap(RoutesOnSettled, (observer) =>
      observer.settled(input)
    ).pipe(Effect.provide(routesOver(recording)));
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

  test("BD-064: a RouteRun whose enqueue fails once is still queued, not dropped at ERROR", async () => {
    const jobs = await Effect.runPromise(
      routedBy({ ...settled, run: triggered }, 1)
    );
    expect(jobs.map((job) => job._tag)).toEqual(["RouteRun"]);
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
