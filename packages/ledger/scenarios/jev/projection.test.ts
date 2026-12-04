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

const background = {
  rawEvents: 128,
  calls: 4,
  candidates: 8,
  inputTokens: 600,
  outputTokens: 25,
  unmeteredCalls: 0,
  failedCalls: 0,
};

test("projects scenario-only and mixed raw-event rates independently", () => {
  expect(
    projectJevCost(sample, { scenarioEvents: 20, noiseEvents: 0 })
  ).toMatchObject({
    calls: 10,
    candidates: 16,
    inputTokens: 2000,
    outputTokens: 40,
    costUsd: 0.000_084,
  });
  expect(
    projectJevCost(sample, { scenarioEvents: 20, noiseEvents: 256 }, background)
  ).toMatchObject({
    calls: 18,
    candidates: 32,
    inputTokens: 3200,
    outputTokens: 90,
    costUsd: 0.000_134_4,
  });
  expect(
    projectJevCost(sample, { scenarioEvents: 0, noiseEvents: 256 }, background)
  ).toMatchObject({ calls: 8, inputTokens: 1200 });
});

test("does not project missing or incomplete observations", () => {
  expect(projectJevCost(sample, sample.volume)).toBeNull();
  expect(
    projectJevCost(sample, sample.volume, { ...background, failedCalls: 1 })
  ).toBeNull();
  expect(
    projectJevCost({ ...sample, unmeteredCalls: 1 }, sample.volume, background)
  ).toBeNull();
  expect(
    projectJevCost(
      { ...sample, volume: { ...sample.volume, scenarioEvents: 0 } },
      sample.volume,
      background
    )
  ).toBeNull();
});
