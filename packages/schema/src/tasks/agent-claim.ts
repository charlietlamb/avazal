import {
  CaptainSnapshot,
  HarnessId,
  Target,
} from "@avazal/harnesses/schema/harness";
import type { RunState } from "@avazal/harnesses/schema/run-state";
import { Schema } from "effect";
import { AgentIdentityId } from "../agents/identity";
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

export const agentKey = (ref: AgentRef): string => {
  switch (ref._tag) {
    case "Captain":
      return `captain:${ref.connectionId}:${ref.captainId}`;
    case "Identity":
      return `identity:${ref.identityId}`;
    case "Harness":
      return `harness:${ref.connectionId}`;
    default:
      return ref satisfies never;
  }
};

export const sameAgent = (left: AgentRef, right: AgentRef) =>
  agentKey(left) === agentKey(right);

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

const RUNNING_STATES: ReadonlySet<AgentState> = new Set([
  "pending",
  "working",
  "needs_you",
]);

export const agentRunning = (
  claim: Pick<AgentClaim, "runId" | "state"> | null
) => claim?.runId != null && RUNNING_STATES.has(claim.state);

export const RUN_AGENT_STATES: Readonly<Record<RunState, AgentState>> = {
  queued: "pending",
  working: "working",
  needs_input: "needs_you",
  review: "done",
  done: "done",
  failed: "failed",
  cancelled: "failed",
  undone: "failed",
};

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

export const AgentProfile = Schema.Struct({
  name: Schema.String,
  harness: Schema.NullOr(HarnessId),
  picture: Schema.NullOr(Schema.String),
  captain: Schema.NullOr(CaptainSnapshot),
}).annotations({
  identifier: "AgentProfile",
  description:
    "How the agent shows: its name, harness, the identity's or Slack bot's picture, and the captain it is when it is one.",
});
export type AgentProfile = typeof AgentProfile.Type;

export const ClaimPerson = Schema.Struct({
  id: UserId.annotations({
    description: "The member the agent acts for, from the workspace's members.",
  }),
  name: Schema.String,
});
export type ClaimPerson = typeof ClaimPerson.Type;

export const PastClaim = Schema.Struct({
  agent: AgentRef,
  profile: AgentProfile,
  since: Schema.DateTimeUtc,
  endedAt: Schema.DateTimeUtc,
});
export type PastClaim = typeof PastClaim.Type;

export const AgentHandoffMode = Schema.Literal("assign", "inform", "start");
export type AgentHandoffMode = typeof AgentHandoffMode.Type;

export const InformDelivery = Schema.Literal(
  "queued",
  "unconfirmed",
  "delivered"
);
export type InformDelivery = typeof InformDelivery.Type;

export const MAX_INSTRUCTIONS = 4000;

export const HandoffInstructions = Schema.Trim.pipe(
  Schema.minLength(1),
  Schema.maxLength(MAX_INSTRUCTIONS)
).annotations({
  description:
    "The requester's own instructions for the agent, sent with an Inform or Start handoff.",
});

export const AgentClaim = Schema.Struct({
  instructions: Schema.optional(HandoffInstructions),
  informDelivery: Schema.optional(InformDelivery),
  mode: Schema.optional(AgentHandoffMode),
  informedAt: Schema.optional(Schema.DateTimeUtc),
  agent: AgentRef,
  profile: AgentProfile,
  target: Schema.NullOr(Target),
  runId: Schema.NullOr(AgentRunId),
  state: AgentState,
  via: Schema.NullOr(ClaimPerson),
  linkedFrom: ClaimSource,
  links: Schema.Array(ClaimLink),
  heartbeatAt: Schema.NullOr(Schema.DateTimeUtc),
  since: Schema.DateTimeUtc,
  history: Schema.Array(PastClaim),
}).annotations({
  identifier: "AgentClaim",
  description:
    "Who picked the item up: an agent, the project and run it works in, and the person it acts for.",
});
export type AgentClaim = typeof AgentClaim.Type;

export const ChoiceThread = Schema.Struct({
  id: AgentRunId,
  title: Schema.String,
  state: AgentState,
}).annotations({
  identifier: "ChoiceThread",
  description: "An existing thread of the agent that the item can link to.",
});
export type ChoiceThread = typeof ChoiceThread.Type;

export const AgentChoice = Schema.Struct({
  modes: Schema.optional(Schema.Array(AgentHandoffMode)),
  thread: Schema.optional(ChoiceThread),
  agent: AgentRef,
  profile: AgentProfile,
  target: Schema.NullOr(Target),
}).annotations({ identifier: "AgentChoice" });
export type AgentChoice = typeof AgentChoice.Type;

export const AgentPick = Schema.Struct({
  mode: Schema.optional(AgentHandoffMode),
  runId: Schema.optional(AgentRunId).annotations({
    description:
      "An existing thread of the agent to link instead of starting one.",
  }),
  instructions: Schema.optional(HandoffInstructions),
  agent: Schema.Union(AgentRef, Schema.Literal("me"), Schema.Null),
  target: Schema.optionalWith(Schema.NullOr(Target), {
    default: () => null,
  }),
}).annotations({
  description:
    'A person picks an agent from the choices or null to clear; an agent passes "me" to claim the item or null to end its own claim.',
});
export type AgentPick = typeof AgentPick.Type;
