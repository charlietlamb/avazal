import { describe, expect, test } from "bun:test";
import { RunSettled, type Settled } from "@avazal/agents/ports/run-settled";
import type { RunRow } from "@avazal/agents/repositories/run-rows";
import { Effect, Layer } from "effect";
import {
  RequesterNoticeOnSettled,
  RoutesOnSettled,
  RunSettledLive,
  TrackingOnSettled,
} from "../../src/agents/run-settled";

const run: RunRow = {
  id: "arun_settled",
  organizationId: "org_settled",
  requesterUserId: "user_settled",
  credentialId: null,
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
