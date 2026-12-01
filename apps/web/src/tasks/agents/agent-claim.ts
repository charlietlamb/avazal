import {
  type AgentChoice,
  type AgentClaim,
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
}: Pick<AgentChoice, "agent" | "target">) =>
  `${agentKey(agent)}@${target?.id ?? ""}`;

export const pendingClaim = (
  choice: AgentChoice,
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

export const pickValue = (
  choice: AgentChoice | undefined,
  via: ClaimPerson | null,
  now: DateTime.Utc
): FieldValue =>
  choice === undefined
    ? EMPTY_VALUE
    : { _tag: "Agent", claim: pendingClaim(choice, via, now) };

export const pickOf = (value: FieldValue): AgentPick => {
  const claim = claimOf(value);
  return {
    agent: claim?.agent ?? null,
    target: claim?.target ?? null,
  };
};
