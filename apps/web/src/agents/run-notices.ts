import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import type { RunState } from "@avazal/schema/agents/runs/events";
import type { AgentRunId } from "@avazal/schema/agents/runs/ids";
import type { RunView } from "@avazal/schema/agents/runs/run";
import type {
  Transcript,
  TranscriptPart,
} from "@avazal/schema/agents/runs/transcript";
import type { Notice } from "@avazal/schema/chat/notices/notice";

type Outcome = "asks" | "finished" | "failed";

export interface RunChange {
  readonly outcome: Outcome;
  readonly run: RunView;
}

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

const FALLBACK: Readonly<Record<Outcome, string>> = {
  asks: "Waiting for your answer",
  finished: "Ready for you to review",
  failed: "Stopped before it could finish",
};

const DETAIL_LIMIT = 140;
const MARKDOWN_LEAD = /^(?:#+|[-*>]|\d+\.)\s+/;

export type RunStates = ReadonlyMap<AgentRunId, RunState>;

export const statesOf = (runs: readonly RunView[]): RunStates =>
  new Map(runs.map((run) => [run.id, run.state]));

const outcomeOf = (state: RunState | undefined) =>
  state === undefined ? undefined : OUTCOME[state];

export const runChanges = (
  before: RunStates,
  runs: readonly RunView[],
  requesterId: string
): readonly RunChange[] =>
  runs.flatMap((run) => {
    const outcome = outcomeOf(run.state);
    const previous = before.get(run.id);
    return outcome === undefined ||
      previous === undefined ||
      run.requesterId !== requesterId ||
      outcomeOf(previous) === outcome
      ? []
      : [{ run, outcome }];
  });

const lineOf = (text: string | null | undefined) => {
  const line = text
    ?.split("\n")
    .map((part) => part.trim().replace(MARKDOWN_LEAD, ""))
    .find((part) => part !== "");
  return line === undefined ? null : line.slice(0, DETAIL_LIMIT);
};

const latest = <Tag extends TranscriptPart["_tag"]>(
  parts: readonly TranscriptPart[],
  tag: Tag
) =>
  parts.findLast(
    (part): part is Extract<TranscriptPart, { _tag: Tag }> => part._tag === tag
  );

const pullRequestLine = (parts: readonly TranscriptPart[]) => {
  const pr = latest(parts, "PullRequest");
  if (pr === undefined) {
    return null;
  }
  const label = pr.number === null ? "a pull request" : `PR #${pr.number}`;
  return pr.title === null ? `Opened ${label}` : `Opened ${label}: ${pr.title}`;
};

const detailOf = (outcome: Outcome, { parts, reason }: Transcript) => {
  const report = lineOf(latest(parts, "Report")?.summary);
  const text = lineOf(latest(parts, "Text")?.text);
  switch (outcome) {
    case "asks":
      return lineOf(latest(parts, "Question")?.text) ?? lineOf(reason) ?? text;
    case "failed":
      return lineOf(reason) ?? report;
    default:
      return report ?? lineOf(pullRequestLine(parts)) ?? text;
  }
};

export const runNotice = (
  { run, outcome }: RunChange,
  transcript: Transcript | null
): Notice => ({
  id: `agent:${run.id}:${outcome}:${run.updatedAt.getTime()}`,
  reason: "agent",
  delivery: "native",
  inApp: true,
  at: run.updatedAt,
  title: `${HARNESS_INFO[run.harness].name} ${HEADLINE[outcome]} · ${run.title}`,
  body:
    (transcript === null ? null : detailOf(outcome, transcript)) ??
    FALLBACK[outcome],
  path: `/agents?run=${run.id}`,
  place:
    run.source._tag === "ChatThread"
      ? {
          conversationId: run.source.conversationId,
          threadRootId: run.source.threadRootId,
        }
      : null,
});
