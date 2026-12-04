import { HttpApiSchema } from "@effect/platform";
import { Schema } from "effect";

export const AgentFailure = Schema.Literal(
  "unauthorized",
  "rate_limited",
  "rejected",
  "unavailable"
);
export type AgentFailure = typeof AgentFailure.Type;

export class AgentRejected extends Schema.TaggedError<AgentRejected>()(
  "AgentRejected",
  { reason: AgentFailure, message: Schema.String },
  HttpApiSchema.annotations({ status: 502 })
) {}
