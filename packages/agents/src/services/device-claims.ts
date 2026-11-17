import { Database } from "@avazal/db/client";
import type { AgentDeviceId } from "@avazal/schema/agents/device-id";
import { type ClaimedRun, DeviceHarness } from "@avazal/schema/agents/devices";
import { Target } from "@avazal/schema/agents/runs/harness";
import type { AgentRunId } from "@avazal/schema/agents/runs/ids";
import type { Member } from "@avazal/schema/principal";
import { Clock, Effect, Option, Schema } from "effect";
import { RunReplies } from "../ports/run-replies";
import { Devices } from "../repositories/devices";
import { requesterOf } from "../repositories/requesters";
import { RunStore } from "../repositories/run-store";
import { makeDeviceAccess } from "./device-access";

export const makeDeviceClaim = Effect.gen(function* () {
  const db = yield* Database;
  const devices = yield* Devices;
  const store = yield* RunStore;
  const replies = yield* RunReplies;
  const permission = yield* makeDeviceAccess;
  const claimNext = (member: Member, deviceId: AgentDeviceId) =>
    Effect.gen(function* () {
      const device = yield* devices.heartbeat(member, deviceId);
      while (true) {
        const claimed = yield* devices.claim(deviceId, member.organizationId);
        if (Option.isNone(claimed)) {
          return null;
        }
        const found = yield* store.row(claimed.value);
        if (Option.isNone(found)) {
          continue;
        }
        const row = found.value;
        if (!(yield* permission(device, row.requesterUserId))) {
          yield* store.append(row, [
            {
              event: {
                _tag: "StateChanged",
                state: "failed",
                detail: `${device.ownerName} no longer lets you start runs on their computer.`,
              },
              key: "local-refused",
            },
          ]);
          yield* replies.refresh(row.id);
          continue;
        }
        const events = yield* store.events(row.organizationId, row.id, 0);
        const prompt = events.find(
          ({ event }) => event._tag === "UserMessage"
        )?.event;
        if (prompt?._tag !== "UserMessage") {
          return yield* Effect.die(new Error("device run has no prompt"));
        }
        yield* store.append(row, [
          {
            event: { _tag: "StateChanged", state: "working" },
            key: "device-claimed",
          },
        ]);
        yield* replies.refresh(row.id);
        return {
          requesterName: (yield* requesterOf(db, {
            userId: row.requesterUserId,
          })).name,
          runId: row.id as AgentRunId,
          harness: Schema.decodeUnknownSync(DeviceHarness)(row.harness),
          folderId: Schema.decodeUnknownSync(Target)(row.target).id,
          prompt: prompt.text,
          title: row.title,
        } satisfies ClaimedRun;
      }
    });
  return (member: Member, deviceId: AgentDeviceId) =>
    Effect.gen(function* () {
      const deadline = (yield* Clock.currentTimeMillis) + 25_000;
      while (true) {
        const run = yield* claimNext(member, deviceId);
        if (run !== null || (yield* Clock.currentTimeMillis) >= deadline) {
          return run;
        }
        yield* Effect.sleep("500 millis");
      }
    }).pipe(Effect.withSpan("DeviceRuns.claim"));
});
