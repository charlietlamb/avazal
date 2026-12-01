import { Schema } from "effect";
import { AgentIdentityId } from "../agents/identity";
import { Target } from "../agents/runs/harness";
import { AgentConnectionId, AgentRunId } from "../agents/runs/ids";
import { UserId } from "../principal";

export const AgentRef = Schema.Union(
  Schema.TaggedStruct("Captain", {
    connectionId: AgentConnectionId,
    captainId: Schema.String.annotations({
      description: "A captain of the connection's project, from its captains.",
    }),
  }),
  Schema.TaggedStruct("Identity", { identityId: AgentIdentityId }),
  Schema.TaggedStruct("Harness", { connectionId: AgentConnectionId })
);
export type AgentRef = typeof AgentRef.Type;

export const AgentState = Schema.Literal(
  "pending",
  "working",
  "needs_you",
  "pr_open",
  "merged",
  "done",
  "failed",
  "stale"
);
export type AgentState = typeof AgentState.Type;

export const ClaimSource = Schema.Literal(
  "run",
  "mcp",
  "api",
  "slack_thread",
  "slack_cell",
  "manual"
);
export type ClaimSource = typeof ClaimSource.Type;

export const ClaimLink = Schema.Struct({
  label: Schema.String,
  url: Schema.String,
});
export type ClaimLink = typeof ClaimLink.Type;

export const AgentClaim = Schema.Struct({
  agent: AgentRef,
  target: Schema.NullOr(Target),
  runId: Schema.NullOr(AgentRunId),
  state: AgentState,
  via: Schema.NullOr(UserId),
  linkedFrom: ClaimSource,
  links: Schema.Array(ClaimLink),
  heartbeatAt: Schema.NullOr(Schema.DateTimeUtc),
  since: Schema.DateTimeUtc,
}).annotations({
  identifier: "AgentClaim",
  description:
    "Who picked the item up: an agent, the project and run it works in, and the person it acts for.",
});
export type AgentClaim = typeof AgentClaim.Type;
