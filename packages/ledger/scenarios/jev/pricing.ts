export const SCENARIO_JEV_MODEL = "jev-1.13.0";
export const JEV_MAX_INPUT_TOKENS = 65_536;

export const scenarioJevCostUsd = (inputTokens: number) =>
  (inputTokens * 42) / 1_000_000_000;
