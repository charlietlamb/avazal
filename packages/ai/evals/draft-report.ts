import { inventedFacts } from "./draft-judge";
import {
  coveredGaps,
  type DraftResult,
  failureReasons,
} from "./draft-scorecard";
import { barTable } from "./report";
import type { Bar } from "./suite";

interface DraftReportInput {
  readonly draftModel: string;
  readonly judgeModel: string;
  readonly perf: readonly Bar[];
  readonly quality: readonly Bar[];
  readonly results: readonly DraftResult[];
}

const cell = (text: string) =>
  text.replaceAll("|", "\\|").replaceAll("\n", " ");

const caseRow = (r: DraftResult) => {
  const j = r.judgement;
  const s = r.style;
  return [
    r.case.id,
    r.outcome._tag === "Accepted" ? "ok" : r.outcome.reason,
    String(r.attempts),
    r.judgeError === null
      ? `${coveredGaps(r)}/${r.case.expected.requiredGaps.length}`
      : "unjudged",
    j === null ? "-" : String(inventedFacts(j).length),
    j === null
      ? "-"
      : `${j.mustAnswer.filter((m) => m.answered).length}/${j.mustAnswer.length}`,
    s === null ? "-" : s.lengthRatio.toFixed(2),
    s === null
      ? "-"
      : `${s.draftGreeting}/${s.draftSignOff}${s.styleConsistent ? "" : " (x)"}`,
    String(j?.answersEverythingScore ?? "-"),
    String(j?.soundsLikeExamplesScore ?? "-"),
    `${(r.latencyMs / 1000).toFixed(1)} s`,
  ].join(" | ");
};

const caseTable = (results: readonly DraftResult[]) =>
  [
    "| Case | Outcome | Attempts | Gaps | Invented | Answered | Length ratio | Greeting/sign-off | Answers | Voice | Latency |",
    "|---|---|---|---|---|---|---|---|---|---|---|",
    ...results.map((r) => `| ${caseRow(r)} |`),
  ].join("\n");

const draftText = (r: DraftResult) =>
  r.outcome._tag === "Accepted"
    ? [
        "```text",
        r.outcome.draft.body,
        "```",
        "",
        r.outcome.draft.gaps.length === 0
          ? "Gaps: none."
          : `Gaps: ${r.outcome.draft.gaps.map((gap) => `{{gap:${gap.id}}} ${gap.label} (${gap.question})`).join("; ")}`,
      ].join("\n")
    : "No draft (generation failed after one retry).";

const judgeNotes = (r: DraftResult) =>
  r.judgement === null
    ? []
    : [
        "",
        `Judge: answers ${r.judgement.answersEverythingScore} (${cell(r.judgement.answersEverythingReason)}); voice ${r.judgement.soundsLikeExamplesScore} (${cell(r.judgement.soundsLikeExamplesReason)}).`,
      ];

const failureSection = (r: DraftResult) =>
  [
    `### ${r.case.id}: ${failureReasons(r).join(", ")}`,
    "",
    `Rationale: ${r.case.rationale}`,
    "",
    draftText(r),
    ...judgeNotes(r),
  ].join("\n");

const overturnedSection = (results: readonly DraftResult[]) => {
  const lines = results.flatMap((r) =>
    r.overturned.map((claim) => `- ${r.case.id}: ${cell(claim)}`)
  );
  return lines.length === 0 ? "None." : lines.join("\n");
};

export const draftReport = (input: DraftReportInput) => {
  const failures = input.results.filter((r) => failureReasons(r).length > 0);
  return [
    "# Draft golden set",
    "",
    `${input.results.length} synthetic cases from \`packages/ai/evals/drafts/cases.json\`. Drafts by \`${input.draftModel}\` through the production \`draftPrompt\` and \`generateChecked\` (generate, check, one retry). Judged by \`${input.judgeModel}\`.`,
    "",
    "Prices: Haiku 5.5 $0.10 / $0.50 and Sonnet 5.5 $2 / $10 per million input / output tokens, from the claude-api skill model table (cached 2026-10-06). Draft cost counts usage from decoded attempts only; a malformed attempt reports no usage.",
    "",
    "## Bars",
    "",
    barTable(input.quality),
    "",
    "## Perf and cost",
    "",
    barTable(input.perf),
    "",
    "## Cases",
    "",
    caseTable(input.results),
    "",
    "## Invented-fact flags overturned on verification",
    "",
    "A second Sonnet pass rechecks each claim the first judge marked invented against the thread, instructions, examples and case notes. A claim counts as invented only when both passes agree.",
    "",
    overturnedSection(input.results),
    "",
    "## Failures",
    "",
    failures.length === 0 ? "None." : failures.map(failureSection).join("\n\n"),
    "",
  ].join("\n");
};
