import { HttpApiEndpoint, HttpApiGroup, HttpApiSchema } from "@effect/platform";
import { Schema } from "effect";
import { Authentication } from "../principal";
import { AgentDeviceId } from "./device-id";
import {
  ClaimedRun,
  DeviceReport,
  DeviceRunDraft,
  DeviceRunStatus,
  DeviceRunUpdate,
  DeviceView,
} from "./devices";
import { AgentRejected, RunNotFound } from "./runs/errors";
import { AgentRunId } from "./runs/ids";
import { RunView } from "./runs/run";

export class DeviceNotFound extends Schema.TaggedError<DeviceNotFound>()(
  "DeviceNotFound",
  { message: Schema.String },
  HttpApiSchema.annotations({ status: 404 })
) {}
export class LocalRunRefused extends Schema.TaggedError<LocalRunRefused>()(
  "LocalRunRefused",
  { message: Schema.String },
  HttpApiSchema.annotations({ status: 403 })
) {}

const PATH = "/v1/agents/devices";
const DevicePath = Schema.Struct({ deviceId: AgentDeviceId });

export class AgentDevicesApi extends HttpApiGroup.make("agentDevices")
  .add(
    HttpApiEndpoint.put("report", `${PATH}/:deviceId`)
      .setPath(DevicePath)
      .setPayload(DeviceReport)
      .addSuccess(DeviceView)
      .addError(DeviceNotFound)
  )
  .add(HttpApiEndpoint.get("list", PATH).addSuccess(Schema.Array(DeviceView)))
  .add(
    HttpApiEndpoint.post("start", `${PATH}/:deviceId/runs`)
      .setPath(DevicePath)
      .setPayload(DeviceRunDraft)
      .addSuccess(RunView, { status: 201 })
      .addError(DeviceNotFound)
      .addError(LocalRunRefused)
      .addError(AgentRejected)
  )
  .add(
    HttpApiEndpoint.post("claim", `${PATH}/:deviceId/claim`)
      .setPath(DevicePath)
      .addSuccess(Schema.NullOr(ClaimedRun))
      .addError(DeviceNotFound)
  )
  .add(
    HttpApiEndpoint.post("events", "/v1/agents/device-runs/:runId/events")
      .setPath(Schema.Struct({ runId: AgentRunId }))
      .setPayload(DeviceRunUpdate)
      .addSuccess(DeviceRunStatus)
      .addError(RunNotFound)
  )
  .middleware(Authentication) {}
