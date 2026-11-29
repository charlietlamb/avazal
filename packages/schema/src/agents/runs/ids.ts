import { Schema } from "effect";

export const AgentRunId = Schema.TemplateLiteral("arun_", Schema.String)
  .pipe(Schema.brand("AgentRunId"))
  .annotations({ identifier: "AgentRunId" });
export type AgentRunId = typeof AgentRunId.Type;

export const AgentConnectionId = Schema.TemplateLiteral("acred_", Schema.String)
  .pipe(Schema.brand("AgentConnectionId"))
  .annotations({ identifier: "AgentConnectionId" });
export type AgentConnectionId = typeof AgentConnectionId.Type;

export const AskId = Schema.TemplateLiteral("aask_", Schema.String)
  .pipe(Schema.brand("AskId"))
  .annotations({ identifier: "AskId" });
export type AskId = typeof AskId.Type;
