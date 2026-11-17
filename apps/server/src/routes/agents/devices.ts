import { DeviceRuns } from "@avazal/agents/services/device-runs";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import { CurrentMember } from "@avazal/schema/principal";
import { HttpApiBuilder } from "@effect/platform";
import { Effect } from "effect";

export const AgentDevicesApiLive = HttpApiBuilder.group(
  AvazalApi,
  "agentDevices",
  (handlers) =>
    Effect.gen(function* () {
      const devices = yield* DeviceRuns;
      return handlers
        .handle("report", ({ path, payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            devices.report(member, path.deviceId, payload)
          )
        )
        .handle("list", () => Effect.flatMap(CurrentMember, devices.list))
        .handle("start", ({ path, payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            devices.start(member, path.deviceId, payload)
          )
        )
        .handle("claim", ({ path }) =>
          Effect.flatMap(CurrentMember, (member) =>
            devices.claim(member, path.deviceId)
          )
        )
        .handle("events", ({ path, payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            devices.events(member, path.runId, payload)
          )
        );
    })
);
