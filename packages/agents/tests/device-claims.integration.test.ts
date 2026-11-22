import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { agentRun } from "@avazal/db/schema";
import { AgentDeviceId } from "@avazal/schema/agents/device-id";
import { it } from "@avazal/testing/effect-test";
import { eq } from "drizzle-orm";
import { Effect, Option } from "effect";
import { Devices } from "../src/repositories/devices";
import { RunStore } from "../src/repositories/run-store";
import { DeviceRuns } from "../src/services/device-runs";
import { tenancy } from "./support/agents-test-live";
import { draft, report, TestLive } from "./support/device-runs-test-live";

it.live(TestLive)("device claim recovery", (it) => {
  it.effect(
    "leases only one queued run per claim and leaves the rest available",
    () =>
      Effect.gen(function* () {
        const { alice } = yield* tenancy("device-single-claim");
        const service = yield* DeviceRuns;
        const devices = yield* Devices;
        const store = yield* RunStore;
        const id = AgentDeviceId.make("adev_single_claim");
        yield* service.report(alice, id, report);
        const runs = yield* Effect.forEach([0, 1, 2], () =>
          service.start(alice, id, draft)
        );
        const first = Option.getOrThrow(
          yield* devices.claim(id, alice.organizationId)
        );
        expect(runs.some((run) => run.id === first)).toBe(true);
        for (const run of runs) {
          const row = Option.getOrThrow(yield* store.row(run.id));
          expect(row.externalId).toBe(run.id === first ? first : null);
          expect(row.leaseOwner).toBe(run.id === first ? id : null);
          if (run.id !== first) {
            expect(row.leaseUntil).toBeNull();
          }
        }
        const remaining = yield* Effect.all(
          [
            devices.claim(id, alice.organizationId),
            devices.claim(id, alice.organizationId),
          ],
          { concurrency: "unbounded" }
        );
        expect(new Set([first, ...remaining.flatMap(Option.toArray)])).toEqual(
          new Set(runs.map((run) => run.id))
        );
        expect(
          Option.isNone(yield* devices.claim(id, alice.organizationId))
        ).toBe(true);
      })
  );

  it.effect(
    "recovers lost responses once, but never acknowledged or final runs",
    () =>
      Effect.gen(function* () {
        const { alice, bob } = yield* tenancy("device-recovery");
        const service = yield* DeviceRuns;
        const devices = yield* Devices;
        const store = yield* RunStore;
        const db = yield* Database;
        const id = AgentDeviceId.make("adev_recovery");
        const other = AgentDeviceId.make("adev_other");
        yield* service.report(alice, id, report);
        yield* service.report(alice, other, report);
        const run = yield* service.start(bob, id, draft);
        expect((yield* service.claim(alice, id))?.runId).toBe(run.id);
        const claimed = Option.getOrThrow(yield* store.row(run.id));
        expect(claimed.leaseOwner).toBe(id);
        expect(claimed.leaseUntil).not.toBeNull();
        expect(
          Option.isNone(yield* devices.claim(id, alice.organizationId))
        ).toBe(true);
        const expire = (runId: string) =>
          Effect.promise(() =>
            db
              .update(agentRun)
              .set({ leaseUntil: new Date(0) })
              .where(eq(agentRun.id, runId))
          );
        yield* expire(run.id);
        expect(
          Option.isNone(yield* devices.claim(other, alice.organizationId))
        ).toBe(true);
        const recovered = yield* Effect.all(
          [
            devices.claim(id, alice.organizationId),
            devices.claim(id, alice.organizationId),
          ],
          { concurrency: "unbounded" }
        );
        expect(recovered.flatMap(Option.toArray)).toEqual([run.id]);
        expect(
          Option.getOrThrow(yield* store.row(run.id)).leaseUntil?.getTime()
        ).toBeGreaterThan(claimed.leaseUntil?.getTime() ?? 0);
        expect(
          (yield* Effect.flip(service.events(bob, run.id, { events: [] })))._tag
        ).toBe("RunNotFound");
        expect(Option.getOrThrow(yield* store.row(run.id)).leaseOwner).toBe(id);
        yield* service.events(alice, run.id, { events: [] });
        const acknowledged = Option.getOrThrow(yield* store.row(run.id));
        expect(acknowledged.leaseOwner).toBeNull();
        expect(acknowledged.leaseUntil).toBeNull();
        yield* expire(run.id);
        expect(
          Option.isNone(yield* devices.claim(id, alice.organizationId))
        ).toBe(true);
        const final = yield* service.start(alice, id, draft);
        yield* service.claim(alice, id);
        yield* store.append(Option.getOrThrow(yield* store.row(final.id)), [
          {
            event: { _tag: "StateChanged", state: "cancelled" },
            key: "cancel",
          },
        ]);
        yield* expire(final.id);
        expect(
          Option.isNone(yield* devices.claim(id, alice.organizationId))
        ).toBe(true);
      })
  );

  it.effect("recovers a lease lost before the working state was appended", () =>
    Effect.gen(function* () {
      const { alice } = yield* tenancy("device-partial-claim");
      const service = yield* DeviceRuns;
      const devices = yield* Devices;
      const db = yield* Database;
      const id = AgentDeviceId.make("adev_partial");
      yield* service.report(alice, id, report);
      const run = yield* service.start(alice, id, draft);
      expect(
        Option.getOrThrow(yield* devices.claim(id, alice.organizationId))
      ).toBe(run.id);
      yield* Effect.promise(() =>
        db
          .update(agentRun)
          .set({ leaseUntil: new Date(0) })
          .where(eq(agentRun.id, run.id))
      );
      expect((yield* service.claim(alice, id))?.runId).toBe(run.id);
    })
  );
});
