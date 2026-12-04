import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import type { AgentRunId } from "@avazal/schema/agents/runs/ids";
import type { RunView } from "@avazal/schema/agents/runs/run";
import type {
  Transcript,
  TranscriptPart,
} from "@avazal/schema/agents/runs/transcript";
import type { RunNoticeOutcome } from "@avazal/schema/ambient/effects";
import { WORKSPACE_PATHS } from "@avazal/schema/public/workspace-path";

const HEADLINE: Readonly<Record<RunNoticeOutcome, string>> = {
  asks: "needs you",
  finished: "finished",
  failed: "failed",
};

const FALLBACK: Readonly<Record<RunNoticeOutcome, string>> = {
  asks: "Waiting for your answer",
  finished: "Ready for you to review",
  failed: "Stopped before it could finish",
};

const DETAIL_LIMIT = 140;
const MARKDOWN_LEAD = /^(?:#+|[-*>]|\d+\.)\s+/;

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

const detailOf = (outcome: RunNoticeOutcome, { parts, reason }: Transcript) => {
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

export const reportText = (transcript: Transcript | null) => {
  const summary =
    transcript === null
      ? undefined
      : (
          latest(transcript.parts, "Report")?.summary ??
          latest(transcript.parts, "Text")?.text
        )?.trim();
  return summary === undefined || summary === "" ? null : summary;
};

export const runNoticePath = (runId: AgentRunId) =>
  `${WORKSPACE_PATHS.agents}?run=${runId}`;

export const runNoticeText = (
  run: Pick<RunView, "harness" | "title">,
  outcome: RunNoticeOutcome,
  transcript: Transcript | null
) => ({
  title: `${HARNESS_INFO[run.harness].name} ${HEADLINE[outcome]} · ${run.title}`,
  body:
    (transcript === null ? null : detailOf(outcome, transcript)) ??
    FALLBACK[outcome],
});
