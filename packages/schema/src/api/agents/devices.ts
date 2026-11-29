import { HttpApiEndpoint, HttpApiGroup, HttpApiSchema } from "@effect/platform";
import { Schema } from "effect";
import { Device, DeviceRegistration } from "../../agents/devices/device";
import {
  DeviceCommandResult,
  DeviceRunEvents,
} from "../../agents/devices/device-command";
import { DEVICES_PATH } from "../../agents/devices/devices-api";
import { DeviceNotFound, RunNotFound } from "../../agents/runs/errors";
import {
  AgentDeviceId,
  AgentRunId,
  DeviceCommandId,
} from "../../agents/runs/ids";
import { Authentication } from "../authentication";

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
