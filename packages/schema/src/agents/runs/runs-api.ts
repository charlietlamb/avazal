import { Schema } from "effect";
import { Envelope } from "./events";
import type { AgentRunId } from "./ids";
import { RunView } from "./run";

export const RunSnapshot = Schema.Struct({
  run: RunView,
  events: Schema.Array(Envelope),
});
export type RunSnapshot = typeof RunSnapshot.Type;

export const RUNS_PATH = "/v1/agents/runs";

export const runEventsPath = (runId: AgentRunId) =>
  `${RUNS_PATH}/${runId}/events`;
