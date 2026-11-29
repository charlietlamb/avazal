import { Schema } from "effect";

export const AgentRunId = Schema.TemplateLiteral("arun_", Schema.String)
  .pipe(Schema.brand("AgentRunId"))
  .annotations({ identifier: "AgentRunId" });
export type AgentRunId = typeof AgentRunId.Type;

export const AgentConnectionId = Schema.TemplateLiteral("acred_", Schema.String)
  .pipe(Schema.brand("AgentConnectionId"))
  .annotations({ identifier: "AgentConnectionId" });
export type AgentConnectionId = typeof AgentConnectionId.Type;

export const AgentDeviceId = Schema.TemplateLiteral("adev_", Schema.String)
  .pipe(Schema.brand("AgentDeviceId"))
  .annotations({ identifier: "AgentDeviceId" });
export type AgentDeviceId = typeof AgentDeviceId.Type;

export const DeviceCommandId = Schema.TemplateLiteral("adcmd_", Schema.String)
  .pipe(Schema.brand("DeviceCommandId"))
  .annotations({ identifier: "DeviceCommandId" });
export type DeviceCommandId = typeof DeviceCommandId.Type;

export const AskId = Schema.TemplateLiteral("aask_", Schema.String)
  .pipe(Schema.brand("AskId"))
  .annotations({ identifier: "AskId" });
export type AskId = typeof AskId.Type;
