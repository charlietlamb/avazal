import { Schema } from "effect";

export const AgentDeviceId = Schema.TemplateLiteral("adev_", Schema.String)
  .pipe(Schema.brand("AgentDeviceId"))
  .annotations({ identifier: "AgentDeviceId" });
export type AgentDeviceId = typeof AgentDeviceId.Type;
