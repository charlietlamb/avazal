import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { agentDeviceCommand } from "@avazal/db/schema";
import type { DeviceCli } from "@avazal/schema/agents/connections/access";
import { AgentDeviceId } from "@avazal/schema/agents/runs/ids";
import type { Member } from "@avazal/schema/principal";
import { it } from "@avazal/testing/effect-test";
import { eq } from "drizzle-orm";
import { Chunk, Clock, Effect, Fiber, Option, Stream } from "effect";
import { Connections } from "../src/repositories/connections";
import { Devices } from "../src/repositories/devices";
import { RunStore } from "../src/repositories/run-store";
import { DeviceRuns } from "../src/services/device-runs";
import { RunControl } from "../src/services/run-control";
import { AgentsTestLive, startRun, tenancy } from "./support/agents-test-live";

const signedIn = (cli: DeviceCli) => ({
  cli,
  version: "2.1.0",
  signedIn: true,
  account: "alice@example.com",
  plan: "max",
  targets: [{ id: "demo", label: "acme/web" }],
});

const linkedDevice = (member: Member, slug: string, cli: DeviceCli) =>
  Effect.gen(function* () {
    const devices = yield* Devices;
    const connections = yield* Connections;
    const deviceId = AgentDeviceId.make(`adev_${slug}`);
    yield* devices.register(member, deviceId, {
      name: "Alice's Mac",
      clis: [signedIn(cli)],
    });
    const connection = yield* connections.connect(member, {
      _tag: "LinkDevice",
      deviceId,
      cli,
    });
    return { deviceId, connection };
  });

const claimOne = (member: Member, deviceId: AgentDeviceId) =>
  Effect.flatMap(DeviceRuns, (runs) =>
    Effect.flatMap(runs.commands(member, deviceId), (stream) =>
      Effect.map(Stream.runCollect(Stream.take(stream, 1)), Chunk.toArray)
    )
  );

const stateOf = (runId: string) =>
  Effect.flatMap(RunStore, (store) =>
    Effect.map(store.row(runId), (row) => Option.getOrThrow(row).state)
  );

it.live(AgentsTestLive)("device runs", (it) => {
  it.effect(
    "a fake desktop claims the command and drives the run to done",
    () =>
      Effect.gen(function* () {
        const { alice } = yield* tenancy("device-done");
        const runs = yield* DeviceRuns;
        const { deviceId, connection } = yield* linkedDevice(
          alice,
          "done",
          "claude"
        );
        expect(connection.access).toMatchObject({
          _tag: "Device",
          deviceId,
          cli: "claude",
          version: "2.1.0",
          plan: "max",
          online: true,
        });
        const run = yield* startRun(alice, connection.id, "Fix the login bug");
        const [command] = yield* claimOne(alice, deviceId);
        expect(command?.runId).toBe(run.id);
        expect(command?.payload).toEqual({
          _tag: "Start",
          cli: "claude",
          prompt: "Fix the login bug",
          targetId: "demo",
        });
        if (command === undefined) {
          return yield* Effect.die(new Error("no command claimed"));
        }
        yield* runs.done(alice, deviceId, command.id, {
          _tag: "Started",
          sessionId: "session_01",
          url: "https://claude.ai/code/session_01",
        });
        expect(yield* stateOf(run.id)).toBe("working");
        yield* runs.report(alice, deviceId, run.id, [
          { _tag: "TextDone", partId: "p1", text: "Fixed the login redirect." },
          { _tag: "StateChanged", state: "done" },
        ]);
        expect(yield* stateOf(run.id)).toBe("done");
      })
  );

  it.effect(
    "a run started while the desktop is connected reaches it at once",
    () =>
      Effect.gen(function* () {
        const { alice } = yield* tenancy("device-prompt");
        const { deviceId, connection } = yield* linkedDevice(
          alice,
          "prompt",
          "claude"
        );
        const waiting = yield* Effect.fork(claimOne(alice, deviceId));
        yield* Effect.sleep("500 millis");
        const started = yield* Clock.currentTimeMillis;
        const run = yield* startRun(alice, connection.id);
        const [command] = yield* Fiber.join(waiting).pipe(
          Effect.timeoutFail({
            duration: "5 seconds",
            onTimeout: () => new Error("command waited for the fallback poll"),
          }),
          Effect.orDie
        );
        const waited = (yield* Clock.currentTimeMillis) - started;
        expect(command?.runId).toBe(run.id);
        expect(waited).toBeLessThan(2000);
      })
  );

  it.effect("follow-ups reach the desktop as Send commands", () =>
    Effect.gen(function* () {
      const { alice } = yield* tenancy("device-send");
      const runs = yield* DeviceRuns;
      const control = yield* RunControl;
      const { deviceId, connection } = yield* linkedDevice(
        alice,
        "send",
        "claude"
      );
      const run = yield* startRun(alice, connection.id);
      const [start] = yield* claimOne(alice, deviceId);
      if (start === undefined) {
        return yield* Effect.die(new Error("no command claimed"));
      }
      yield* runs.done(alice, deviceId, start.id, {
        _tag: "Started",
        sessionId: "session_02",
        url: null,
      });
      yield* control.send(alice, run.id, {
        text: "Add a test too",
        delivery: "queue",
      });
      const [send] = yield* claimOne(alice, deviceId);
      expect(send?.payload).toEqual({
        _tag: "Send",
        cli: "claude",
        sessionId: "session_02",
        text: "Add a test too",
      });
    })
  );

  it.effect("fails a run whose command sat queued for a day", () =>
    Effect.gen(function* () {
      const { alice } = yield* tenancy("device-expire");
      const runs = yield* DeviceRuns;
      const db = yield* Database;
      const { connection } = yield* linkedDevice(alice, "expire", "codex");
      const run = yield* startRun(alice, connection.id);
      yield* Effect.promise(() =>
        db
          .update(agentDeviceCommand)
          .set({ createdAt: new Date(Date.now() - 25 * 60 * 60 * 1000) })
          .where(eq(agentDeviceCommand.runId, run.id))
      );
      yield* runs.expire;
      expect(yield* stateOf(run.id)).toBe("failed");
    })
  );

  it.effect("keeps device connections personal", () =>
    Effect.gen(function* () {
      const { alice, bob } = yield* tenancy("device-personal");
      const runs = yield* DeviceRuns;
      const connections = yield* Connections;
      const { deviceId, connection } = yield* linkedDevice(
        alice,
        "personal",
        "claude"
      );
      expect(connection.shared).toBe(false);
      expect(yield* connections.list(bob)).toEqual([]);
      const resolved = yield* Effect.flip(
        connections.resolve(bob, connection.id)
      );
      expect(resolved._tag).toBe("ConnectionNotFound");
      const stolen = yield* Effect.flip(runs.commands(bob, deviceId));
      expect(stolen._tag).toBe("DeviceNotFound");
      const relinked = yield* Effect.flip(
        connections.connect(bob, {
          _tag: "LinkDevice",
          deviceId,
          cli: "claude",
        })
      );
      expect(relinked._tag).toBe("AgentRejected");
    })
  );
});
