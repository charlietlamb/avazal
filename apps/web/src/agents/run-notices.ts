import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import type { RunState } from "@avazal/schema/agents/runs/events";
import type { AgentRunId } from "@avazal/schema/agents/runs/ids";
import type { RunView } from "@avazal/schema/agents/runs/run";
import type { Notice } from "@avazal/schema/chat/notices/notice";

type Outcome = "asks" | "finished" | "failed";

const OUTCOME: Partial<Record<RunState, Outcome>> = {
  needs_input: "asks",
  review: "finished",
  done: "finished",
  failed: "failed",
};

const HEADLINE: Readonly<Record<Outcome, string>> = {
  asks: "needs you",
  finished: "finished",
  failed: "failed",
};

export type RunStates = ReadonlyMap<AgentRunId, RunState>;

export const statesOf = (runs: readonly RunView[]): RunStates =>
  new Map(runs.map((run) => [run.id, run.state]));

const outcomeOf = (state: RunState | undefined) =>
  state === undefined ? undefined : OUTCOME[state];

export const runNotices = (
  before: RunStates,
  runs: readonly RunView[],
  requesterId: string
): readonly Notice[] =>
  runs.flatMap((run) => {
    const outcome = outcomeOf(run.state);
    const previous = before.get(run.id);
    if (
      outcome === undefined ||
      previous === undefined ||
      run.requesterId !== requesterId ||
      outcomeOf(previous) === outcome
    ) {
      return [];
    }
    return [
      {
        id: `agent:${run.id}:${outcome}:${run.updatedAt.getTime()}`,
        reason: "agent",
        delivery: "native",
        at: run.updatedAt,
        title: `${HARNESS_INFO[run.harness].name} ${HEADLINE[outcome]}`,
        body: run.title,
        path: `/agents?run=${run.id}`,
        place:
          run.source._tag === "ChatThread"
            ? {
                conversationId: run.source.conversationId,
                threadRootId: run.source.threadRootId,
              }
            : null,
      },
    ];
  });
