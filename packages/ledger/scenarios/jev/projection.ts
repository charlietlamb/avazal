import { scenarioJevCostUsd } from "./pricing";

interface Volume {
  readonly noiseEvents: number;
  readonly scenarioEvents: number;
}

interface Observation {
  readonly calls: number;
  readonly inputTokens: number;
  readonly outputTokens: number;
  readonly unmeteredCalls: number;
  readonly volume: Volume;
}

export const projectJevCost = (sample: Observation, volume: Volume) => {
  if (sample.volume.scenarioEvents === 0 || sample.unmeteredCalls > 0) {
    return null;
  }

  const scale = volume.scenarioEvents / sample.volume.scenarioEvents;
  const inputTokens = sample.inputTokens * scale;
  return {
    volume,
    calls: sample.calls * scale,
    inputTokens,
    outputTokens: sample.outputTokens * scale,
    costUsd: scenarioJevCostUsd(inputTokens),
  };
};
