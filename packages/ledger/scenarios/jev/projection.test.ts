import { expect, test } from "bun:test";
import { projectJevCost } from "./projection";

const sample = {
  volume: { scenarioEvents: 10, noiseEvents: 90 },
  calls: 5,
  candidates: 8,
  inputTokens: 1000,
  outputTokens: 20,
  unmeteredCalls: 0,
};

test("projects Jev from scenario events without extrapolating over noise", () => {
  const volume = { scenarioEvents: 20, noiseEvents: 999_980 };
  expect(projectJevCost(sample, volume)).toEqual({
    volume,
    calls: 10,
    candidates: 16,
    candidatesPerScenarioEvent: 0.8,
    inputTokens: 2000,
    outputTokens: 40,
    costUsd: 0.000_084,
  });
  expect(projectJevCost(sample, { ...volume, scenarioEvents: 0 })?.calls).toBe(
    0
  );
});

test("cannot infer rates from unknown usage or an all-noise sample", () => {
  expect(projectJevCost({ ...sample, unmeteredCalls: 1 }, sample.volume)).toBe(
    null
  );
  expect(
    projectJevCost(
      { ...sample, volume: { ...sample.volume, scenarioEvents: 0 } },
      sample.volume
    )
  ).toBe(null);
});
