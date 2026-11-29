import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { agentRun } from "@avazal/db/schema";
import { AgentDeviceId } from "@avazal/schema/agents/device-id";
import { it } from "@avazal/testing/effect-test";
import { eq } from "drizzle-orm";
import { Effect } from "effect";
import { RunStore } from "../src/repositories/run-store";
import { DeviceRuns } from "../src/services/device-runs";
import { RunControl } from "../src/services/run-control";
import { tenancy } from "./support/agents-test-live";

import { draft, report, TestLive } from "./support/device-runs-test-live";

it.live(TestLive)("device events", (it) => {
  it.effect(
    "accepts owner events, rejects follow-ups and preserves cancellation",
    () =>
      Effect.gen(function* () {
        const { alice, bob, carol } = yield* tenancy("device-events");
        const service = yield* DeviceRuns;
        const control = yield* RunControl;
        const store = yield* RunStore;
        const id = AgentDeviceId.make("adev_events");
        yield* service.report(alice, id, report);
        const run = yield* service.start(bob, id, draft);
        expect((yield* store.list(alice)).map(({ id }) => id)).toContain(
          run.id
        );
        expect((yield* Effect.flip(control.cancel(alice, run.id)))._tag).toBe(
          "RunNotFound"
        );
        expect(
          (yield* Effect.flip(
            control.send(bob, run.id, { text: "Again", delivery: "steer" })
          )).message
        ).toBe("Runs on a teammate's computer don't take follow-ups yet.");
        expect(
          (yield* Effect.flip(
            control.answer(alice, run.id, { questionId: "q", answer: "Yes" })
          ))._tag
        ).toBe("AgentRejected");
        for (const member of [bob, carol]) {
          expect(
            (yield* Effect.flip(service.events(member, run.id, { events: [] })))
              ._tag
          ).toBe("RunNotFound");
        }
        yield* service.claim(alice, id);
        expect(yield* service.events(alice, run.id, { events: [] })).toEqual({
          state: "working",
        });
        const update = {
          events: [
            {
              event: {
                _tag: "TextDone" as const,
                partId: "part-1",
                text: "Hello",
              },
              key: "text-1",
            },
          ],
        };
        yield* service.events(alice, run.id, update);
        yield* service.events(alice, run.id, update);
        expect(
          (yield* store.events(alice.organizationId, run.id, 0)).filter(
            ({ event }) => event._tag === "TextDone"
          )
        ).toHaveLength(1);
        yield* control.cancel(bob, run.id);
        expect(
          yield* service.events(alice, run.id, {
            events: [
              { event: { _tag: "StateChanged", state: "done" }, key: "late" },
            ],
          })
        ).toEqual({ state: "cancelled" });
        expect(
          (yield* store.events(alice.organizationId, run.id, 0)).some(
            ({ event }) =>
              event._tag === "StateChanged" && event.state === "done"
          )
        ).toBe(false);
        const db = yield* Database;
        const [row] = yield* Effect.promise(() =>
          db.select().from(agentRun).where(eq(agentRun.id, run.id))
        );
        expect(row?.connectionId).toBeNull();
        expect(row?.access).toBe("device");
      })
  );
});
