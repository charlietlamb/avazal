import { Devices } from "@avazal/agents/repositories/devices";
import { DeviceRuns } from "@avazal/agents/services/device-runs";
import {
  DEVICE_COMMAND_EVENT,
  encodeDeviceCommand,
} from "@avazal/schema/agents/devices/device-command";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import { CurrentMember } from "@avazal/schema/principal";
import { HttpApiBuilder } from "@effect/platform";
import { Effect, Stream } from "effect";
import { liveStream, sessionCheck, sseResponse } from "../../http/hint-stream";

export const AgentDevicesApiLive = HttpApiBuilder.group(
  AvazalApi,
  "agentDevices",
  (handlers) =>
    Effect.gen(function* () {
      const devices = yield* Devices;
      const runs = yield* DeviceRuns;

      return handlers
        .handle("list", () =>
          Effect.flatMap(CurrentMember, devices.list).pipe(
            Effect.withSpan("AgentDevicesApi.list")
          )
        )
        .handle("register", ({ path, payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            devices.register(member, path.deviceId, payload)
          ).pipe(
            Effect.withSpan("AgentDevicesApi.register"),
            Effect.annotateLogs({ deviceId: path.deviceId })
          )
        )
        .handle("commands", ({ path }) =>
          Effect.gen(function* () {
            const member = yield* CurrentMember;
            const commands = yield* runs.commands(member, path.deviceId);
            const sessionState = yield* sessionCheck(member);
            return yield* sseResponse(
              liveStream(
                commands.pipe(
                  Stream.map(
                    (command) =>
                      `id: ${command.id}\nevent: ${DEVICE_COMMAND_EVENT}\ndata: ${encodeDeviceCommand(command)}`
                  )
                ),
                sessionState
              ),
              sessionState
            );
          }).pipe(
            Effect.withSpan("AgentDevicesApi.commands"),
            Effect.annotateLogs({ deviceId: path.deviceId })
          )
        )
        .handle("done", ({ path, payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            runs.done(member, path.deviceId, path.commandId, payload)
          ).pipe(
            Effect.withSpan("AgentDevicesApi.done"),
            Effect.annotateLogs({
              deviceId: path.deviceId,
              commandId: path.commandId,
            })
          )
        )
        .handle("report", ({ path, payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            runs.report(member, path.deviceId, path.runId, payload.events)
          ).pipe(
            Effect.withSpan("AgentDevicesApi.report"),
            Effect.annotateLogs({ deviceId: path.deviceId, runId: path.runId })
          )
        );
    })
);
