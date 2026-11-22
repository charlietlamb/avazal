import { Schema } from "effect";

export const AgentRunId = Schema.TemplateLiteral("arun_", Schema.String)
  .pipe(Schema.brand("AgentRunId"))
  .annotations({ identifier: "AgentRunId" });
export type AgentRunId = typeof AgentRunId.Type;

export const AgentCredentialId = Schema.TemplateLiteral("acred_", Schema.String)
  .pipe(Schema.brand("AgentCredentialId"))
  .annotations({ identifier: "AgentCredentialId" });
export type AgentCredentialId = typeof AgentCredentialId.Type;

export const AskId = Schema.TemplateLiteral("aask_", Schema.String)
  .pipe(Schema.brand("AskId"))
  .annotations({ identifier: "AskId" });
export type AskId = typeof AskId.Type;
