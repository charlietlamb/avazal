import { HttpApiEndpoint, HttpApiGroup, HttpApiSchema } from "@effect/platform";
import { Schema } from "effect";
import { Authentication } from "../../authentication";
import { DeviceNotFound, RunNotFound } from "../runs/errors";
import { AgentDeviceId, AgentRunId, DeviceCommandId } from "../runs/ids";
import { Device, DeviceRegistration } from "./device";
import { DeviceCommandResult, DeviceRunEvents } from "./device-command";

export const DEVICES_PATH = "/v1/agents/devices";

export const devicePath = (deviceId: AgentDeviceId) =>
  `${DEVICES_PATH}/${encodeURIComponent(deviceId)}`;

const DevicePath = Schema.Struct({ deviceId: AgentDeviceId });

export class AgentDevicesApi extends HttpApiGroup.make("agentDevices")
  .add(
    HttpApiEndpoint.get("list", DEVICES_PATH).addSuccess(Schema.Array(Device))
  )
  .add(
    HttpApiEndpoint.put("register", `${DEVICES_PATH}/:deviceId`)
      .setPath(DevicePath)
      .setPayload(DeviceRegistration)
      .addSuccess(Device)
      .addError(DeviceNotFound)
  )
  .add(
    HttpApiEndpoint.get("commands", `${DEVICES_PATH}/:deviceId/commands`)
      .setPath(DevicePath)
      .addError(DeviceNotFound)
  )
  .add(
    HttpApiEndpoint.post(
      "done",
      `${DEVICES_PATH}/:deviceId/commands/:commandId/done`
    )
      .setPath(
        Schema.Struct({ ...DevicePath.fields, commandId: DeviceCommandId })
      )
      .setPayload(DeviceCommandResult)
      .addSuccess(HttpApiSchema.NoContent)
      .addError(DeviceNotFound)
  )
  .add(
    HttpApiEndpoint.post(
      "report",
      `${DEVICES_PATH}/:deviceId/runs/:runId/events`
    )
      .setPath(Schema.Struct({ ...DevicePath.fields, runId: AgentRunId }))
      .setPayload(DeviceRunEvents)
      .addSuccess(HttpApiSchema.NoContent)
      .addError(DeviceNotFound)
      .addError(RunNotFound)
  )
  .middleware(Authentication) {}
