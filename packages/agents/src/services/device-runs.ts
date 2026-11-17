import type { AgentDeviceId } from "@avazal/schema/agents/device-id";
import {
  type DeviceReport,
  type DeviceRunUpdate,
  type DeviceView,
  deviceOnline,
} from "@avazal/schema/agents/devices";
import { RunNotFound } from "@avazal/schema/agents/runs/errors";
import { isFinal } from "@avazal/schema/agents/runs/events";
import type { AgentRunId } from "@avazal/schema/agents/runs/ids";
import type { Member } from "@avazal/schema/principal";
import { Clock, Context, Effect, Layer, Option } from "effect";
import { RunReplies } from "../ports/run-replies";
import { Devices } from "../repositories/devices";
import { stateOf } from "../repositories/run-rows";
import { RunStore } from "../repositories/run-store";
import { makeDeviceAccess } from "./device-access";
import { makeDeviceClaim } from "./device-claims";
import { makeDeviceStart } from "./device-start";

const make = Effect.gen(function* () {
  const devices = yield* Devices;
  const store = yield* RunStore;
  const replies = yield* RunReplies;
  const permission = yield* makeDeviceAccess;
  const view = (
    member: Member,
    device: Effect.Effect.Success<ReturnType<typeof devices.get>>
  ) =>
    Effect.gen(function* () {
      return {
        id: device.id as AgentDeviceId,
        name: device.name,
        agents: device.agents,
        folders: device.folders,
        owner: { userId: device.ownerUserId, name: device.ownerName },
        online: deviceOnline(device.lastSeenAt, yield* Clock.currentTimeMillis),
        canStart: yield* permission(device, member.userId),
      } satisfies DeviceView;
    });
  return {
    report: (member: Member, deviceId: AgentDeviceId, report: DeviceReport) =>
      devices.report(member, deviceId, report).pipe(
        Effect.flatMap((device) => view(member, device)),
        Effect.withSpan("DeviceRuns.report")
      ),
    list: (member: Member) =>
      devices.list(member.organizationId).pipe(
        Effect.flatMap((rows) =>
          Effect.forEach(rows, (device) => view(member, device))
        ),
        Effect.withSpan("DeviceRuns.list")
      ),
    start: yield* makeDeviceStart,
    claim: yield* makeDeviceClaim,
    events: (member: Member, runId: AgentRunId, update: DeviceRunUpdate) =>
      Effect.gen(function* () {
        const found = yield* store.row(runId);
        const missing = () =>
          new RunNotFound({ message: "No device run with that id is yours." });
        if (
          Option.isNone(found) ||
          found.value.organizationId !== member.organizationId
        ) {
          return yield* missing();
        }
        const row = found.value;
        if (row.deviceId === null) {
          return yield* missing();
        }
        const device = yield* devices
          .get(member.organizationId, row.deviceId)
          .pipe(Effect.mapError(missing));
        if (device.ownerUserId !== member.userId) {
          return yield* missing();
        }
        if (!isFinal(stateOf(row))) {
          yield* devices.acknowledge(
            member.organizationId,
            row.deviceId,
            runId
          );
          yield* store.append(row, update.events);
          yield* replies.refresh(row.id);
        }
        const current = yield* store.row(runId);
        return {
          state: Option.isSome(current) ? stateOf(current.value) : stateOf(row),
        };
      }).pipe(Effect.withSpan("DeviceRuns.events")),
  };
});

export class DeviceRuns extends Context.Tag("@avazal/agents/DeviceRuns")<
  DeviceRuns,
  Effect.Effect.Success<typeof make>
>() {}
export const DeviceRunsLive = Layer.effect(DeviceRuns, make);
