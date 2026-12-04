import type { RunState } from "@avazal/harnesses/schema/run-state";
import { isLive, latestPart } from "@avazal/schema/agents/runs/describe";
import type { RunView } from "@avazal/schema/agents/runs/run";
import type { Transcript } from "@avazal/schema/agents/runs/transcript";

export type RunPhase = "running" | "done" | "failed";

export const runPhase = (state: RunState): RunPhase | null => {
  if (isLive(state)) {
    return "running";
  }
  if (state === "done" || state === "review") {
    return "done";
  }
  return state === "failed" ? "failed" : null;
};

export const runResult = (
  run: Pick<RunView, "title">,
  transcript: Transcript | undefined
) => {
  const pullRequest =
    transcript === undefined
      ? undefined
      : latestPart(transcript, "PullRequest");
  if (pullRequest === undefined) {
    return run.title;
  }
  return pullRequest.number === null ? "PR" : `PR #${pullRequest.number}`;
};

export const pillRun = (triggerRuns: readonly RunView[]) =>
  triggerRuns
    .filter(({ state }) => runPhase(state) !== null)
    .reduce<RunView | null>(
      (latest, next) =>
        latest === null || next.createdAt > latest.createdAt ? next : latest,
      null
    );
