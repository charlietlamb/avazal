import { expect } from "bun:test";
import { AgentDeviceId } from "@avazal/schema/agents/device-id";
import { it } from "@avazal/testing/effect-test";
import { Effect, Option } from "effect";
import { Devices } from "../src/repositories/devices";
import { LocalRunSettingsRepository } from "../src/repositories/local-run-settings";
import { RunStore } from "../src/repositories/run-store";
import { DeviceRuns } from "../src/services/device-runs";
import { tenancy } from "./support/agents-test-live";

import { draft, report, TestLive } from "./support/device-runs-test-live";

it.live(TestLive)("device runs", (it) => {
  it.effect(
    "reports devices, isolates owners and validates targets and policies",
    () =>
      Effect.gen(function* () {
        const { alice, bob, carol } = yield* tenancy("device-access");
        const service = yield* DeviceRuns;
        const settings = yield* LocalRunSettingsRepository;
        const id = AgentDeviceId.make("adev_access");
        expect(yield* service.list(alice)).toEqual([]);
        const device = yield* service.report(alice, id, report);
        expect(device.online).toBe(true);
        expect(device.canStart).toBe(true);
        expect((yield* Effect.flip(service.report(bob, id, report)))._tag).toBe(
          "DeviceNotFound"
        );
        expect(yield* service.list(carol)).toEqual([]);
        expect((yield* Effect.flip(service.start(carol, id, draft)))._tag).toBe(
          "DeviceNotFound"
        );
        expect(
          (yield* Effect.flip(
            service.start(alice, id, { ...draft, folderId: "unknown" })
          ))._tag
        ).toBe("AgentRejected");
        expect(
          (yield* Effect.flip(
            service.start(alice, id, { ...draft, harness: "codex" })
          ))._tag
        ).toBe("AgentRejected");
        for (const policy of [
          { access: "everyone" as const, members: [], allowed: true },
          { access: "chosen" as const, members: [bob.userId], allowed: true },
          { access: "chosen" as const, members: [], allowed: false },
          { access: "only_me" as const, members: [], allowed: false },
        ]) {
          yield* settings.put(alice, policy);
          expect((yield* service.list(bob))[0]?.canStart).toBe(policy.allowed);
          const run = yield* service.start(alice, id, draft);
          expect(run.deviceId).toBe(id);
          if (policy.allowed) {
            expect((yield* service.start(bob, id, draft)).state).toBe("queued");
          } else {
            expect(
              (yield* Effect.flip(service.start(bob, id, draft)))._tag
            ).toBe("LocalRunRefused");
          }
        }
        expect((yield* Effect.flip(service.claim(bob, id)))._tag).toBe(
          "DeviceNotFound"
        );
      })
  );

  it.effect(
    "rechecks access, skips revoked runs and atomically claims once",
    () =>
      Effect.gen(function* () {
        const { alice, bob } = yield* tenancy("device-claims");
        const service = yield* DeviceRuns;
        const devices = yield* Devices;
        const store = yield* RunStore;
        const settings = yield* LocalRunSettingsRepository;
        const id = AgentDeviceId.make("adev_claims");
        yield* service.report(alice, id, report);
        expect(
          Option.isNone(yield* devices.claim(id, alice.organizationId))
        ).toBe(true);
        const refused = yield* service.start(bob, id, draft);
        yield* settings.put(alice, { access: "only_me", members: [] });
        const allowed = yield* service.start(alice, id, draft);
        const claimed = yield* service.claim(alice, id);
        expect(claimed).toMatchObject({
          runId: allowed.id,
          harness: "claude",
          folderId: "project",
          prompt: draft.prompt,
          title: allowed.title,
        });
        expect(claimed?.requesterName).toBeString();
        expect(Option.getOrThrow(yield* store.row(refused.id)).state).toBe(
          "failed"
        );
        expect(Option.getOrThrow(yield* store.row(allowed.id)).watch).toBe(
          false
        );
        const next = yield* service.start(alice, id, draft);
        const claims = yield* Effect.all(
          [
            devices.claim(id, alice.organizationId),
            devices.claim(id, alice.organizationId),
          ],
          { concurrency: "unbounded" }
        );
        expect(claims.flatMap(Option.toArray)).toEqual([next.id]);
      })
  );
});
