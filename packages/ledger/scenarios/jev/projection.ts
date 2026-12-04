import type { Effect } from "effect";
import type { makeJevMeter } from "./meter";
import { scenarioJevCostUsd } from "./pricing";

interface Volume {
  readonly noiseEvents: number;
  readonly scenarioEvents: number;
}

interface Usage {
  readonly calls: number;
  readonly candidates: number;
  readonly inputTokens: number;
  readonly outputTokens: number;
  readonly unmeteredCalls: number;
}

interface Observation extends Usage {
  readonly failedCalls?: number;
  readonly volume: Volume;
}

interface BackgroundObservation extends Usage {
  readonly failedCalls: number;
  readonly rawEvents: number;
}

type Meter = Effect.Effect.Success<ReturnType<typeof makeJevMeter>>;
type Snapshot = Effect.Effect.Success<Meter["snapshot"]>;

export const observeJevMeter = (before: Snapshot, after: Snapshot) => {
  const attempts = after.attempts.slice(before.attempts.length);
  return {
    calls: after.calls - before.calls,
    candidates: attempts.reduce(
      (count, attempt) =>
        count + (attempt.status === "measured" ? (attempt.questions ?? 0) : 0),
      0
    ),
    inputTokens: after.inputTokens - before.inputTokens,
    outputTokens: after.outputTokens - before.outputTokens,
    unmeteredCalls: attempts.filter(({ status }) => status === "unmetered")
      .length,
    replayHits: after.replayHits - before.replayHits,
  };
};

export const projectJevCost = (
  sample: Observation,
  volume: Volume,
  background?: BackgroundObservation
) => {
  if (
    volume.scenarioEvents > 0 &&
    (sample.volume.scenarioEvents === 0 ||
      sample.unmeteredCalls > 0 ||
      sample.failedCalls)
  ) {
    return null;
  }
  if (
    volume.noiseEvents > 0 &&
    (!background?.rawEvents ||
      background.unmeteredCalls ||
      background.failedCalls)
  ) {
    return null;
  }
  const scenarioScale =
    volume.scenarioEvents === 0
      ? 0
      : volume.scenarioEvents / sample.volume.scenarioEvents;
  const backgroundScale = background?.rawEvents
    ? volume.noiseEvents / background.rawEvents
    : 0;
  const scaled = (
    field: "calls" | "candidates" | "inputTokens" | "outputTokens"
  ) =>
    sample[field] * scenarioScale +
    (background?.[field] ?? 0) * backgroundScale;
  const inputTokens = scaled("inputTokens");
  return {
    volume,
    calls: scaled("calls"),
    candidates: scaled("candidates"),
    candidatesPerScenarioEvent: sample.volume.scenarioEvents
      ? sample.candidates / sample.volume.scenarioEvents
      : null,
    candidatesPerBackgroundEvent: background?.rawEvents
      ? background.candidates / background.rawEvents
      : null,
    inputTokens,
    outputTokens: scaled("outputTokens"),
    costUsd: scenarioJevCostUsd(inputTokens),
  };
};
