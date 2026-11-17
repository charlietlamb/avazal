import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { agentDevice, agentRun } from "@avazal/db/schema";
import { AgentDeviceId } from "@avazal/schema/agents/device-id";
import { it } from "@avazal/testing/effect-test";
import { eventually } from "@avazal/testing/eventually";
import { eq } from "drizzle-orm";
import { Effect, Option } from "effect";
import { RunStore } from "../src/repositories/run-store";
import { DeviceRuns } from "../src/services/device-runs";
import { makeRunWatcher } from "../src/services/run-watcher";
import { tenancy } from "./support/agents-test-live";
import { draft, report, TestLive } from "./support/device-runs-test-live";

it.live(TestLive)("device lifecycle", (it) => {
  it.effect(
    "queues offline and the cloud watcher defensively releases device runs",
    () =>
      Effect.scoped(
        Effect.gen(function* () {
          const { alice } = yield* tenancy("device-offline");
          const service = yield* DeviceRuns;
          const store = yield* RunStore;
          const db = yield* Database;
          const id = AgentDeviceId.make("adev_offline");
          yield* service.report(alice, id, report);
          yield* Effect.promise(() =>
            db
              .update(agentDevice)
              .set({ lastSeenAt: new Date(0) })
              .where(eq(agentDevice.id, id))
          );
          expect((yield* service.list(alice))[0]?.online).toBe(false);
          const run = yield* service.start(alice, id, draft);
          expect(run.state).toBe("queued");
          expect(Option.getOrThrow(yield* store.row(run.id)).watch).toBe(false);
          yield* Effect.promise(() =>
            db
              .update(agentRun)
              .set({ watch: true })
              .where(eq(agentRun.id, run.id))
          );
          const watcher = yield* makeRunWatcher;
          yield* watcher.tick;
          const released = yield* eventually(
            store.row(run.id),
            (row) => Option.isSome(row) && !row.value.watch
          );
          expect(Option.getOrThrow(released).state).toBe("queued");
          expect((yield* service.claim(alice, id))?.runId).toBe(run.id);
          expect((yield* service.list(alice))[0]?.online).toBe(true);
          expect(
            (yield* service.report(alice, id, { ...report, name: "Renamed" }))
              .name
          ).toBe("Renamed");
        })
      )
  );

  it.effect("long-polls an empty queue and returns null", () =>
    Effect.gen(function* () {
      const { alice } = yield* tenancy("device-empty");
      const service = yield* DeviceRuns;
      const id = AgentDeviceId.make("adev_empty");
      yield* service.report(alice, id, {
        name: "Empty",
        agents: [],
        folders: [],
      });
      expect(yield* service.claim(alice, id)).toBeNull();
      expect((yield* service.list(alice))[0]?.online).toBe(true);
    })
  );
});
