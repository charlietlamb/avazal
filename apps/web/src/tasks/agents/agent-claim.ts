import {
  type AgentChoice,
  type AgentClaim,
  type AgentHandoffMode,
  type AgentPick,
  agentKey,
  type ClaimPerson,
} from "@avazal/schema/tasks/agent-claim";
import { EMPTY_VALUE, type FieldValue } from "@avazal/schema/tasks/tasks";
import type { DateTime } from "effect";

export const claimOf = (value: FieldValue | undefined): AgentClaim | null =>
  value?._tag === "Agent" ? value.claim : null;

export const choiceId = ({
  agent,
  target,
  thread,
}: Pick<AgentChoice, "agent" | "target" | "thread">) =>
  `${agentKey(agent)}@${target?.id ?? ""}${thread === undefined ? "" : `#${thread.id}`}`;

export const pendingClaim = (
  choice: Omit<AgentChoice, "thread">,
  via: ClaimPerson | null,
  now: DateTime.Utc
): AgentClaim => ({
  ...choice,
  runId: null,
  state: "pending",
  via,
  linkedFrom: "manual",
  links: [],
  heartbeatAt: null,
  since: now,
  history: [],
});

const handoffOf = (
  thread: AgentChoice["thread"],
  mode: AgentHandoffMode | undefined,
  instructions: string | undefined
) => {
  if (thread !== undefined) {
    return { runId: thread.id, state: thread.state };
  }
  return {
    ...(mode === undefined ? {} : { mode }),
    ...(instructions === undefined ? {} : { instructions }),
  };
};

export const pickValue = (
  choice: AgentChoice | undefined,
  via: ClaimPerson | null,
  now: DateTime.Utc,
  mode?: AgentHandoffMode,
  instructions?: string
): FieldValue => {
  if (choice === undefined) {
    return EMPTY_VALUE;
  }
  const { thread, ...agent } = choice;
  return {
    _tag: "Agent",
    claim: {
      ...pendingClaim(agent, via, now),
      ...handoffOf(thread, mode, instructions),
    },
  };
};

export const pickOf = (value: FieldValue): AgentPick => {
  const claim = claimOf(value);
  return {
    ...(claim?.mode === undefined ? {} : { mode: claim.mode }),
    ...(claim?.runId == null ? {} : { runId: claim.runId }),
    ...(claim?.instructions === undefined
      ? {}
      : { instructions: claim.instructions }),
    agent: claim?.agent ?? null,
    target: claim?.target ?? null,
  };
};
