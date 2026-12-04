import type { HarnessClient } from "@avazal/harnesses/harness";
import { harnessError } from "@avazal/harnesses/harness-error";
import type { DeviceCli } from "@avazal/schema/agents/connections/access";
import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import { DeviceCommandId } from "@avazal/schema/agents/runs/ids";
import { Effect, Option, Schema, Stream } from "effect";
import type { DeviceCommandsShape } from "../../repositories/device-commands";
import { clisOf, type DeviceRow } from "../../repositories/devices";

const isPending = Schema.is(DeviceCommandId);

export const deviceClient = (
  device: DeviceRow,
  cli: DeviceCli,
  commands: DeviceCommandsShape
): HarnessClient => {
  const target = { deviceId: device.id, organizationId: device.organizationId };
  const name = HARNESS_INFO[cli].name;
  return {
    probe: Option.match(
      Option.fromNullable(clisOf(device).find((status) => status.cli === cli)),
      {
        onNone: () =>
          Effect.fail(
            harnessError(
              "rejected",
              `${name} isn't installed on ${device.name}.`
            )
          ),
        onSome: (status) =>
          status.signedIn
            ? Effect.succeed({
                principal: status.account ?? device.name,
                targets: status.targets,
              })
            : Effect.fail(
                harnessError(
                  "unauthorized",
                  `Sign in to ${name} on ${device.name} first.`
                )
              ),
      }
    ),
    start: (input) =>
      Effect.map(
        commands.enqueue(target, input.requestId, {
          _tag: "Start",
          cli,
          prompt: input.prompt,
          targetId: input.targetId,
        }),
        (id) => ({ id, url: null })
      ),
    send: (externalId, message) =>
      isPending(externalId)
        ? Effect.fail(
            harnessError(
              "rejected",
              `${device.name} hasn't started this session yet.`
            )
          )
        : Effect.asVoid(
            commands.enqueue(target, null, {
              _tag: "Send",
              cli,
              sessionId: externalId,
              text: message.text,
            })
          ),
    cancel: (externalId) =>
      isPending(externalId) ? commands.withdraw(externalId) : Effect.void,
    events: () => Stream.empty,
    find: () => Effect.succeedNone,
  };
};
