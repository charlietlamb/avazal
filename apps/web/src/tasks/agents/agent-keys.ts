import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import {
  type AgentClaim,
  type AgentState,
  agentKey,
} from "@avazal/schema/tasks/agent-claim";
import { harnessName } from "@/tasks/agents/agent-text";
import type { FieldKey } from "@/tasks/filters/field-keys";

export const STATE_LABELS: Readonly<Record<AgentState, string>> = {
  pending: "Pending",
  working: "Working",
  needs_you: "Needs you",
  pr_open: "PR open",
  merged: "Merged",
  done: "Done",
  failed: "Failed",
  stale: "Stale",
};

export const STATE_ORDER = Object.keys(STATE_LABELS);

const named = (id: string, label: string, detail?: string): FieldKey => ({
  id,
  label,
  rank: label.toLowerCase(),
  ...(detail === undefined ? {} : { detail }),
});

const detailOf = ({ profile, target }: AgentClaim) =>
  [harnessName(profile.harness), target?.label]
    .filter(
      (part): part is string =>
        part !== null && part !== undefined && part !== profile.name
    )
    .join(" · ");

export const agentKeys = (claim: AgentClaim): readonly FieldKey[] => {
  const { agent, profile, state, target, via } = claim;
  const { captain, harness } = profile;
  return [
    named(`agent:${agentKey(agent)}`, profile.name, detailOf(claim)),
    ...(harness === null
      ? []
      : [named(`harness:${harness}`, HARNESS_INFO[harness].name)]),
    ...(captain === null ? [] : [named(`captain:${captain.id}`, captain.name)]),
    ...(target === null ? [] : [named(`project:${target.id}`, target.label)]),
    {
      id: `state:${state}`,
      label: STATE_LABELS[state],
      rank: STATE_ORDER.indexOf(state),
    },
    ...(via === null
      ? []
      : [named(`via:${via.id}`, `Delegated by ${via.name}`)]),
  ];
};
