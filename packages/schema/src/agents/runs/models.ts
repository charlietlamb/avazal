import { Schema } from "effect";
import type { HarnessId } from "./harness";

export interface AgentModel {
  readonly id: string;
  readonly label: string;
}

interface ModelChoice {
  readonly fallback: string;
  readonly models: readonly AgentModel[];
}

export const AGENT_MODELS = {
  claude: {
    fallback: "claude-sonnet-5-5",
    models: [
      { id: "claude-opus-5-5", label: "Opus 5.5" },
      { id: "claude-sonnet-5-5", label: "Sonnet 5.5" },
      { id: "claude-haiku-5-5", label: "Haiku 5.5" },
    ],
  },
  codex: {
    fallback: "gpt-6.2-sol",
    models: [
      { id: "gpt-6.2-astra", label: "GPT-6.2 Astra" },
      { id: "gpt-6.2-sol", label: "GPT-6.2 Sol" },
      { id: "gpt-6.1-terra", label: "GPT-6.1 Terra" },
    ],
  },
} as const satisfies Partial<Record<HarnessId, ModelChoice>>;

const choiceOf = (harness: HarnessId): ModelChoice | undefined =>
  (AGENT_MODELS as Partial<Record<HarnessId, ModelChoice>>)[harness];

export const modelsOf = (harness: HarnessId): readonly AgentModel[] =>
  choiceOf(harness)?.models ?? [];

export const RunModel = Schema.Struct({
  id: Schema.String.annotations({ description: "The model the run used." }),
  fallbackFrom: Schema.optional(
    Schema.String.annotations({
      description:
        "The model the trigger picked when it was removed or unknown, so the run used the agent's default instead.",
    })
  ),
});
export type RunModel = typeof RunModel.Type;

export const resolveModel = (
  harness: HarnessId,
  picked: string | null | undefined
): RunModel | null => {
  const choice = choiceOf(harness);
  if (choice === undefined) {
    return null;
  }
  if (picked === null || picked === undefined) {
    return { id: choice.fallback };
  }
  return choice.models.some(({ id }) => id === picked)
    ? { id: picked }
    : { id: choice.fallback, fallbackFrom: picked };
};

export const modelLabel = (harness: HarnessId, id: string) =>
  modelsOf(harness).find((model) => model.id === id)?.label ?? id;
