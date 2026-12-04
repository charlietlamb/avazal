import type { RunState } from "@avazal/harnesses/schema/run-state";
import type { AgentRunId } from "@avazal/schema/agents/runs/ids";
import type {
  AgentChoice,
  AgentClaim,
  AgentHandoffMode,
  AgentState,
} from "@avazal/schema/tasks/agent-claim";

const HANDOFF_LABELS = {
  assign: "Assign agent",
  inform: "Assign & inform",
  start: "Assign & start",
} satisfies Record<AgentHandoffMode, string>;

export const confirmLabel = (
  choice: AgentChoice | null,
  claim: AgentClaim | null,
  mode: AgentHandoffMode
) => {
  if (choice === null) {
    return claim === null ? HANDOFF_LABELS[mode] : "Clear agent";
  }
  return choice.thread === undefined ? HANDOFF_LABELS[mode] : "Link thread";
};

export const availableModes = (choice: AgentChoice | null) =>
  choice?.modes ?? (["assign"] as const);

export const preferredMode = (choice: AgentChoice | null) =>
  choice?.modes?.includes("inform") ? "inform" : "assign";

export const handoffHint = (
  choice: AgentChoice | null,
  mode: AgentHandoffMode,
  informDelivery?: AgentClaim["informDelivery"]
) => {
  switch (mode) {
    case "assign":
      if (choice === null) {
        return "Choose an agent, or clear the current assignment.";
      }
      if (choice.thread !== undefined) {
        return "Links this thread. Nothing is sent to it.";
      }
      if (informDelivery === "queued") {
        return "Withdraws the queued handoff. No run starts.";
      }
      return availableModes(choice).length === 1
        ? "This agent only supports assignment."
        : "No context is sent and no run starts.";
    case "inform":
      return `${choice?.profile.name ?? "The agent"} sees this next session. No run starts.`;
    case "start":
      return "Starts work now · 1 run";
    default:
      return mode satisfies never;
  }
};

const ACTIVE_RUN_STATES = {
  pending: "queued",
  working: "working",
  needs_you: "needs_input",
} as const satisfies Partial<Record<AgentState, RunState>>;

export interface ActiveHandoffRun {
  readonly claim: AgentClaim;
  readonly id: AgentRunId;
  readonly state: (typeof ACTIVE_RUN_STATES)[keyof typeof ACTIVE_RUN_STATES];
}

export const activeRunOf = (
  claim: AgentClaim | null
): ActiveHandoffRun | null => {
  if (claim?.runId == null) {
    return null;
  }
  switch (claim.state) {
    case "pending":
    case "working":
    case "needs_you":
      return { claim, id: claim.runId, state: ACTIVE_RUN_STATES[claim.state] };
    default:
      return null;
  }
};
