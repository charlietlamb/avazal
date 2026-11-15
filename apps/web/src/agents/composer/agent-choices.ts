import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import type { CredentialView } from "@avazal/schema/agents/runs/credentials-api";
import type { HarnessId, Target } from "@avazal/schema/agents/runs/harness";
import type { AgentPick } from "@avazal/schema/agents/runs/run";
import { isUsable } from "@/agents/agent-labels";

export interface AgentChoice {
  readonly harness: HarnessId;
  readonly key: string;
  readonly name: string;
  readonly pick: AgentPick;
  readonly target: Target | null;
}

export const pickKey = (pick: AgentPick) =>
  `${pick.credentialId}:${pick.targetId ?? ""}`;

const choicesOf = (credential: CredentialView): readonly AgentChoice[] =>
  (credential.targets.length === 0 ? [null] : credential.targets).map(
    (target) => {
      const pick = {
        credentialId: credential.id,
        targetId: target?.id ?? null,
      };
      return {
        harness: credential.harness,
        key: pickKey(pick),
        name: HARNESS_INFO[credential.harness].name,
        pick,
        target,
      };
    }
  );

export const agentChoices = (
  credentials: readonly CredentialView[]
): readonly AgentChoice[] => credentials.filter(isUsable).flatMap(choicesOf);

export const steppedKey = (
  choices: readonly AgentChoice[],
  from: string | undefined,
  by: number
) => {
  const count = choices.length;
  const index = choices.findIndex((choice) => choice.key === from);
  return choices[(((index + by) % count) + count) % count]?.key;
};

export interface AgentMode {
  readonly active: boolean | null;
  readonly key: string | null;
  readonly picking: boolean;
}

export const IDLE_AGENT: AgentMode = {
  active: null,
  key: null,
  picking: false,
};

export type AgentModeAction =
  | { readonly type: "toggled"; readonly active: boolean }
  | { readonly type: "chosen"; readonly key: string; readonly picking: boolean }
  | { readonly type: "opened" }
  | { readonly type: "closed" }
  | { readonly type: "sent" };

export const agentModeReducer = (
  state: AgentMode,
  action: AgentModeAction
): AgentMode => {
  switch (action.type) {
    case "toggled":
      return { ...state, active: action.active, picking: false };
    case "chosen":
      return { active: true, key: action.key, picking: action.picking };
    case "opened":
      return { ...state, active: true, picking: true };
    case "closed":
      return state.picking ? { ...state, picking: false } : state;
    default:
      return { ...state, active: null, picking: false };
  }
};
