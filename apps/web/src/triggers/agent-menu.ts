import type { HarnessId } from "@avazal/schema/agents/runs/harness";
import {
  type AgentModel,
  modelLabel,
  modelsOf,
  resolveModel,
} from "@avazal/schema/agents/runs/models";
import {
  pickOf,
  type TriggerAgent,
  type TriggerScope,
} from "@avazal/schema/ambient/triggers/trigger";
import {
  type AgentOption,
  choiceOf,
  fitsScope,
} from "@/agents/composer/agent-choices";

const PICKER_HARNESSES: readonly HarnessId[] = [
  "claude",
  "codex",
  "cursor",
  "devin",
  "capy",
];

export const PERSONAL_KEY = "Personal key, not available for team triggers";

export type MenuRow =
  | {
      readonly _tag: "Pick";
      readonly agent: TriggerAgent;
      readonly hint: string | null;
      readonly key: string;
      readonly label: string;
      readonly model: AgentModel | null;
      readonly option: AgentOption;
      readonly selected: boolean;
    }
  | {
      readonly _tag: "Personal";
      readonly key: string;
      readonly option: AgentOption;
    }
  | {
      readonly _tag: "Connect";
      readonly harness: HarnessId;
      readonly key: string;
      readonly muted: boolean;
    };

export interface MenuGroup {
  readonly harness: HarnessId | null;
  readonly key: string;
  readonly label: string | null;
  readonly rows: readonly MenuRow[];
}

const TEAM_KEY = "team key";

const pickRow = (
  option: AgentOption,
  value: TriggerAgent,
  scope: TriggerScope,
  model: AgentModel | null
): MenuRow => {
  const current = pickOf(value);
  const chosen = current?.connectionId === option.id;
  return {
    _tag: "Pick",
    agent: {
      _tag: "Connected",
      ...choiceOf(option, current?.targetId).pick,
      ...(model === null ? {} : { model: model.id }),
    },
    hint: model === null && scope === "team" ? "Team key" : null,
    key: `${option.id}:${model?.id ?? ""}`,
    label: model?.label ?? option.name,
    model,
    option,
    selected:
      chosen &&
      (model === null ||
        resolveModel(option.harness, current?.model)?.id === model.id),
  };
};

const connectRows = (
  harnesses: readonly HarnessId[],
  muted: boolean
): readonly MenuRow[] =>
  harnesses.map((harness) => ({
    _tag: "Connect",
    harness,
    key: harness,
    muted,
  }));

export const agentMenu = (
  options: readonly AgentOption[],
  value: TriggerAgent,
  scope: TriggerScope
): readonly MenuGroup[] => {
  if (options.length === 0) {
    return [
      {
        harness: null,
        key: "connect",
        label: "Connect an agent to run this",
        rows: connectRows(PICKER_HARNESSES, false),
      },
    ];
  }
  const fits = fitsScope(scope);
  const usable = options.filter(fits);
  const modelled = usable.filter(({ harness }) => modelsOf(harness).length > 0);
  const groups = modelled.map(
    (option): MenuGroup => ({
      harness: option.harness,
      key: option.id,
      label: scope === "team" ? `${option.name} · ${TEAM_KEY}` : option.name,
      rows: modelsOf(option.harness).map((model) =>
        pickRow(option, value, scope, model)
      ),
    })
  );
  const connected = new Set(options.map(({ harness }) => harness));
  const withModels = new Set(modelled);
  const singles: readonly MenuRow[] = [
    ...usable
      .filter((option) => !withModels.has(option))
      .map((option) => pickRow(option, value, scope, null)),
    ...options
      .filter((option) => !fits(option))
      .map((option): MenuRow => ({ _tag: "Personal", key: option.id, option })),
    ...connectRows(
      PICKER_HARNESSES.filter((harness) => !connected.has(harness)),
      true
    ),
  ];
  return singles.length === 0
    ? groups
    : [
        ...groups,
        { harness: null, key: "singles", label: null, rows: singles },
      ];
};

export const shownModel = (
  harness: HarnessId | null,
  agent: TriggerAgent | null
) => {
  const model =
    harness === null ? null : resolveModel(harness, pickOf(agent)?.model);
  return harness === null || model === null
    ? null
    : modelLabel(harness, model.id);
};
