import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import { type AgentClaim, agentKey } from "@avazal/schema/tasks/agent-claim";
import type { TaskField, TaskSource } from "@avazal/schema/tasks/tasks";
import {
  type FilterField,
  type FilterValue,
  matchesQuery,
} from "@avazal/ui/lib/table-toolbar/filter-field";
import { FolderIcon } from "@phosphor-icons/react";
import { AgentMark } from "@/components/agents/agent-mark";
import { AgentAvatar } from "@/components/tasks/agents/agent-avatar";
import { claimOf } from "@/tasks/agents/agent-claim";
import { STATE_LABELS, STATE_ORDER } from "@/tasks/agents/agent-keys";

type AgentScope = "agent" | "state" | "project";

const SCOPES: readonly { label: string | null; scope: AgentScope }[] = [
  { scope: "agent", label: null },
  { scope: "state", label: "Agent state" },
  { scope: "project", label: "Agent project" },
];

interface Tally {
  readonly claim: AgentClaim;
  readonly count: number;
  readonly id: string;
  readonly label: string;
}

const tally = (
  claims: readonly AgentClaim[],
  pick: (claim: AgentClaim) => { id: string; label: string } | null
): readonly Tally[] => {
  const seen = new Map<string, Tally>();
  for (const claim of claims) {
    const hit = pick(claim);
    if (hit !== null) {
      seen.set(hit.id, {
        ...hit,
        claim,
        count: (seen.get(hit.id)?.count ?? 0) + 1,
      });
    }
  }
  return [...seen.values()].toSorted((a, b) => a.label.localeCompare(b.label));
};

const projectOf = ({ target }: AgentClaim) =>
  target === null ? null : { id: `project:${target.id}`, label: target.label };

const captainOf = ({ profile }: AgentClaim) =>
  profile.captain === null
    ? null
    : { id: `captain:${profile.captain.id}`, label: profile.captain.name };

const projectRows = (claims: readonly AgentClaim[], depth?: number) =>
  tally(claims, projectOf).map(
    ({ count, id, label }): FilterValue => ({
      count,
      depth,
      detail: "Project",
      icon: <FolderIcon aria-hidden className="size-4 shrink-0 text-icon" />,
      id,
      label,
    })
  );

const captainRows = (claims: readonly AgentClaim[]) =>
  tally(claims, captainOf).map(
    ({ claim, count, id, label }): FilterValue => ({
      count,
      depth: 1,
      detail: "Captain",
      icon: <AgentAvatar profile={claim.profile} />,
      id,
      label,
    })
  );

const harnessRows = (claims: readonly AgentClaim[]) =>
  tally(claims, ({ profile }) =>
    profile.harness === null
      ? null
      : {
          id: `harness:${profile.harness}`,
          label: HARNESS_INFO[profile.harness].name,
        }
  ).flatMap(({ claim, count, id, label }) => {
    const { harness } = claim.profile;
    const members = claims.filter(({ profile }) => profile.harness === harness);
    return [
      {
        count,
        icon:
          harness === null ? null : <AgentMark harness={harness} size={16} />,
        id,
        label,
      },
      ...projectRows(members, 1),
      ...captainRows(members),
    ];
  });

const looseRows = (claims: readonly AgentClaim[]) =>
  tally(claims, ({ agent, profile }) =>
    profile.harness === null
      ? { id: `agent:${agentKey(agent)}`, label: profile.name }
      : null
  ).map(
    ({ claim, count, id, label }): FilterValue => ({
      count,
      icon: <AgentAvatar profile={claim.profile} />,
      id,
      label,
    })
  );

const stateRows = (claims: readonly AgentClaim[]) =>
  tally(claims, ({ state }) => ({
    id: `state:${state}`,
    label: STATE_LABELS[state],
  }))
    .toSorted(
      (a, b) =>
        STATE_ORDER.indexOf(a.claim.state) - STATE_ORDER.indexOf(b.claim.state)
    )
    .map(({ count, id, label }): FilterValue => ({ count, id, label }));

const delegatedRows = (
  claims: readonly AgentClaim[],
  viewerId: string | null
) =>
  viewerId === null
    ? []
    : [
        {
          count: claims.filter(({ via }) => via?.id === viewerId).length,
          id: `via:${viewerId}`,
          label: "Delegated by me",
        },
      ];

const optionsOf = (
  claims: readonly AgentClaim[],
  viewerId: string | null,
  scope: AgentScope
): readonly FilterValue[] => {
  switch (scope) {
    case "state":
      return stateRows(claims);
    case "project":
      return projectRows(claims);
    case "agent":
      return [
        ...delegatedRows(claims, viewerId),
        ...harnessRows(claims),
        ...looseRows(claims),
      ];
    default:
      return scope satisfies never;
  }
};

export const agentFilterFields = (
  base: FilterField,
  field: TaskField,
  source: TaskSource,
  viewerId: string | null
): readonly FilterField[] => {
  const claims = source.tasks.flatMap(
    (task) => claimOf(task.values[field.id]) ?? []
  );
  return SCOPES.map(({ label, scope }) => {
    const options = () => optionsOf(claims, viewerId, scope);
    return {
      ...base,
      id: scope === "agent" ? field.id : `${field.id}/${scope}`,
      label: label ?? base.label,
      valueLabel: (id) =>
        options().find((option) => option.id === id)?.label ?? id,
      values: (query) =>
        options().filter((option) => matchesQuery(query)(option.label)),
    };
  });
};
