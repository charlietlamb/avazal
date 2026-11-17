import type { Connection } from "@avazal/schema/agents/connections/connection";
import type { AgentDeviceId } from "@avazal/schema/agents/device-id";
import type { DeviceHarness } from "@avazal/schema/agents/devices";
import type { RunSelection as AgentPick } from "@avazal/schema/agents/run-selection";
import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import type { HarnessId, Target } from "@avazal/schema/agents/runs/harness";
import type { AgentConnectionId } from "@avazal/schema/agents/runs/ids";
import { isUsable } from "@/agents/agent-labels";

interface OptionBase {
  readonly harness: HarnessId;
  readonly name: string;
  readonly targets: readonly Target[];
}

export type AgentOption = OptionBase &
  (
    | { readonly kind?: "cloud"; readonly id: AgentConnectionId }
    | {
        readonly kind: "device";
        readonly id: string;
        readonly deviceId: AgentDeviceId;
        readonly harness: DeviceHarness;
        readonly online: boolean;
      }
  );

export type AgentChoice = AgentOption & {
  readonly pick: AgentPick;
  readonly target: Target | null;
};

export const selectionId = (pick: AgentPick) =>
  "deviceId" in pick ? `${pick.deviceId}:${pick.harness}` : pick.connectionId;
const selectionTarget = (pick: AgentPick) =>
  "deviceId" in pick ? pick.folderId : pick.targetId;

export const agentOptions = (
  credentials: readonly Connection[]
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
    pick:
      option.kind === "device"
        ? {
            deviceId: option.deviceId,
            harness: option.harness,
            folderId: target?.id ?? "",
          }
        : { connectionId: option.id, targetId: target?.id ?? null },
    target,
  };
};

const pickFor = (picks: readonly AgentPick[], option: AgentOption) =>
  picks.find((pick) => selectionId(pick) === option.id);

export const optionChoice = (
  option: AgentOption,
  picks: readonly AgentPick[]
) => {
  const pick = pickFor(picks, option);
  return choiceOf(
    option,
    pick === undefined ? undefined : selectionTarget(pick)
  );
};

export const selectedChoice = (
  options: readonly AgentOption[],
  picks: readonly AgentPick[]
): AgentChoice | undefined => {
  const option =
    options.find(
      (candidate) =>
        picks[0] !== undefined && selectionId(picks[0]) === candidate.id
    ) ??
    options.find((candidate) => pickFor(picks, candidate) !== undefined) ??
    options[0];
  return option === undefined ? undefined : optionChoice(option, picks);
};

export const remembered = (picks: readonly AgentPick[], pick: AgentPick) => [
  pick,
  ...picks.filter((kept) => selectionId(kept) !== selectionId(pick)),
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
