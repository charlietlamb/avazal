import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import type { CredentialView } from "@avazal/schema/agents/runs/credentials-api";
import type { HarnessId, Target } from "@avazal/schema/agents/runs/harness";
import type { AgentCredentialId } from "@avazal/schema/agents/runs/ids";
import type { AgentPick } from "@avazal/schema/agents/runs/run";
import { isUsable } from "@/agents/agent-labels";

export interface AgentOption {
  readonly harness: HarnessId;
  readonly id: AgentCredentialId;
  readonly name: string;
  readonly targets: readonly Target[];
}

export interface AgentChoice extends AgentOption {
  readonly pick: AgentPick;
  readonly target: Target | null;
}

export const agentOptions = (
  credentials: readonly CredentialView[]
): readonly AgentOption[] =>
  credentials.filter(isUsable).map(({ harness, id, targets }) => ({
    harness,
    id,
    name: HARNESS_INFO[harness].name,
    targets,
  }));

export const choiceOf = (
  option: AgentOption,
  targetId: string | null | undefined
): AgentChoice => {
  const target =
    option.targets.find((candidate) => candidate.id === targetId) ??
    option.targets[0] ??
    null;
  return {
    ...option,
    pick: { credentialId: option.id, targetId: target?.id ?? null },
    target,
  };
};

const pickFor = (picks: readonly AgentPick[], option: AgentOption) =>
  picks.find((pick) => pick.credentialId === option.id);

export const optionChoice = (
  option: AgentOption,
  picks: readonly AgentPick[]
) => choiceOf(option, pickFor(picks, option)?.targetId);

export const selectedChoice = (
  options: readonly AgentOption[],
  picks: readonly AgentPick[]
): AgentChoice | undefined => {
  const option =
    options.find((candidate) => picks[0]?.credentialId === candidate.id) ??
    options.find((candidate) => pickFor(picks, candidate) !== undefined) ??
    options[0];
  return option === undefined ? undefined : optionChoice(option, picks);
};

export const remembered = (picks: readonly AgentPick[], pick: AgentPick) => [
  pick,
  ...picks.filter((kept) => kept.credentialId !== pick.credentialId),
];

export const stepped = <T>(
  items: readonly T[],
  matches: (item: T) => boolean,
  by: number
) => {
  const count = items.length;
  const index = items.findIndex(matches);
  return items[(((index + by) % count) + count) % count];
};

export type AgentMenu =
  | "closed"
  | "agents"
  | "targets"
  | "projects"
  | "captains";

export const inTargets = (menu: AgentMenu) =>
  menu === "targets" || menu === "projects";

export interface AgentMode {
  readonly active: boolean | null;
  readonly menu: AgentMenu;
  readonly pick: AgentPick | null;
}

export const IDLE_AGENT: AgentMode = {
  active: null,
  menu: "closed",
  pick: null,
};

export type AgentModeAction =
  | { readonly type: "toggled"; readonly active: boolean }
  | {
      readonly type: "chosen";
      readonly pick: AgentPick;
      readonly menu: AgentMenu;
    }
  | { readonly type: "browsed"; readonly menu: AgentMenu }
  | { readonly type: "sent" };

export const agentModeReducer = (
  state: AgentMode,
  action: AgentModeAction
): AgentMode => {
  switch (action.type) {
    case "toggled":
      return { ...state, active: action.active, menu: "closed" };
    case "chosen":
      return { active: true, menu: action.menu, pick: action.pick };
    case "browsed":
      return {
        ...state,
        active: action.menu === "closed" ? state.active : true,
        menu: action.menu,
      };
    default:
      return { ...state, active: null, menu: "closed" };
  }
};
