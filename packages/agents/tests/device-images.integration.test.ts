import { expect } from "bun:test";
import { AgentDeviceId } from "@avazal/schema/agents/device-id";
import { it } from "@avazal/testing/effect-test";
import { Effect } from "effect";
import { RunStore } from "../src/repositories/run-store";
import { DeviceRuns } from "../src/services/device-runs";
import { tenancy } from "./support/agents-test-live";
import { draft, report, TestLive } from "./support/device-runs-test-live";

it.live(TestLive)("device images", (it) => {
  it.effect(
    "rejects images before creating a run and accepts empty image lists",
    () =>
      Effect.gen(function* () {
        const { alice, bob } = yield* tenancy("device-images");
        const service = yield* DeviceRuns;
        const store = yield* RunStore;
        const id = AgentDeviceId.make("adev_images");
        yield* service.report(alice, id, report);
        const rejected = yield* Effect.flip(
          service.start(bob, id, {
            ...draft,
            images: [
              { name: "image.png", mimeType: "image/png", data: "eA==" },
            ],
          })
        );
        expect(rejected).toMatchObject({
          _tag: "AgentRejected",
          reason: "rejected",
          message:
            "Images aren't supported for runs on a teammate's computer yet.",
        });
        expect(yield* store.list(bob)).toEqual([]);
        expect(
          (yield* service.start(bob, id, { ...draft, images: [] })).state
        ).toBe("queued");
        expect((yield* service.start(bob, id, draft)).state).toBe("queued");
      })
  );
});
