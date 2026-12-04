import { Database } from "@avazal/db/client";
import { agentConnection } from "@avazal/db/schema";
import { rejected } from "@avazal/harnesses/harness-error";
import { AgentRejected } from "@avazal/harnesses/schema/agent-rejected";
import type { DeviceCli } from "@avazal/schema/agents/connections/access";
import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import {
  AgentConnectionId,
  type AgentDeviceId,
} from "@avazal/schema/agents/runs/ids";
import { makeBrandedId } from "@avazal/schema/ids/make-id";
import type { Member } from "@avazal/schema/principal";
import { Clock, Effect } from "effect";
import { deviceClient } from "../harness/device/device-client";
import { viewOf } from "./connection-rows";
import { DeviceCommands } from "./device-commands";
import { Devices, isOnline } from "./devices";

const notYours = () =>
  new AgentRejected({
    reason: "rejected",
    message: "That Mac isn't linked to your account.",
  });

export const makeLinkDevice = Effect.gen(function* () {
  const db = yield* Database;
  const devices = yield* Devices;
  const commands = yield* DeviceCommands;

  return Effect.fn("Connections.linkDevice")(function* (
    member: Member,
    deviceId: AgentDeviceId,
    cli: DeviceCli
  ) {
    const device = yield* Effect.orElseFail(
      devices.owned(member, deviceId),
      notYours
    );
    const probe = yield* Effect.mapError(
      deviceClient(device, cli, commands).probe,
      rejected
    );
    const id = yield* makeBrandedId(AgentConnectionId, "acred");
    const at = new Date(yield* Clock.currentTimeMillis);
    const linked = {
      label: `${HARNESS_INFO[cli].name} on ${device.name}`,
      principal: probe.principal,
      targets: probe.targets,
      status: "ok",
      updatedAt: at,
    };
    const [row] = yield* Effect.promise(() =>
      db
        .insert(agentConnection)
        .values({
          ...linked,
          id,
          organizationId: member.organizationId,
          ownerUserId: member.userId,
          provider: HARNESS_INFO[cli].provider,
          accessKind: "device",
          hint: "",
          shared: false,
          secret: null,
          deviceId,
          createdAt: at,
        })
        .onConflictDoUpdate({
          target: [agentConnection.deviceId, agentConnection.provider],
          set: linked,
        })
        .returning()
    );
    if (row === undefined) {
      return yield* Effect.die(new Error("linking returned no row"));
    }
    return viewOf(row, member.userId, {
      row: device,
      online: isOnline(device, at),
    });
  });
});
