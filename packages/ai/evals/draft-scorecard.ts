import type { DraftOutcome } from "../src/services/drafts/draft-attempts";
import type { DraftCase } from "./draft-case";
import { inventedFacts, type Judgement } from "./draft-judge";
import type { StyleCheck } from "./draft-style";
import { type Bar, quantile } from "./suite";

export interface DraftResult {
  readonly attempts: number;
  readonly case: DraftCase;
  readonly costUsd: number;
  readonly judgeCostUsd: number;
  readonly judgeError: string | null;
  readonly judgement: Judgement | null;
  readonly latencyMs: number;
  readonly outcome: DraftOutcome;
  readonly overturned: readonly string[];
  readonly style: StyleCheck | null;
}

const LATENCY_BUDGET_MS = 20_000;
const MIN_JUDGE_SCORE = 4;

const percent = (hits: number, total: number) =>
  `${total === 0 ? "100.0" : ((hits / total) * 100).toFixed(1)}% (${hits}/${total})`;

const idsOf = (results: readonly DraftResult[]) =>
  results.length === 0 ? "" : ` [${results.map((r) => r.case.id).join(", ")}]`;

const unjudged = (result: DraftResult) => result.judgeError !== null;

export const coveredGaps = (result: DraftResult) =>
  result.judgement?.requiredGaps.filter((gap) => gap.coveredByGap).length ?? 0;

const missingGaps = (result: DraftResult) => {
  const required = result.case.expected.requiredGaps.length;
  return coveredGaps(result) < required
    ? `gaps ${coveredGaps(result)}/${required}`
    : "";
};

export const failureReasons = (result: DraftResult): readonly string[] => {
  const judgement = result.judgement;
  const style = result.style;
  return [
    result.outcome._tag === "Failed" ? `failed: ${result.outcome.reason}` : "",
    result.judgeError === null
      ? missingGaps(result)
      : `judge error: ${result.judgeError}`,
    (judgement === null ? 0 : inventedFacts(judgement).length) > 0
      ? `invented: ${judgement === null ? "" : inventedFacts(judgement).join("; ")}`
      : "",
    (judgement?.forbiddenPresent.length ?? 0) > 0
      ? `forbidden: ${judgement?.forbiddenPresent.join("; ")}`
      : "",
    (judgement?.mustAnswer.some((item) => !item.answered) ?? false)
      ? "unanswered item"
      : "",
    style !== null && !style.lengthWithinBounds
      ? `length ratio ${style.lengthRatio.toFixed(2)}`
      : "",
    style !== null && !style.styleConsistent
      ? `style ${style.draftGreeting}/${style.draftSignOff} vs ${[...new Set(style.exampleGreetings)].join("|")}/${[...new Set(style.exampleSignOffs)].join("|")}`
      : "",
    (judgement?.answersEverythingScore ?? 5) < MIN_JUDGE_SCORE
      ? `answers ${judgement?.answersEverythingScore}`
      : "",
    (judgement?.soundsLikeExamplesScore ?? 5) < MIN_JUDGE_SCORE
      ? `voice ${judgement?.soundsLikeExamplesScore}`
      : "",
  ].filter((reason) => reason !== "");
};

const average = (values: readonly number[]) =>
  values.length === 0 ? 0 : values.reduce((a, b) => a + b, 0) / values.length;

const judgeBar = (
  name: string,
  results: readonly DraftResult[],
  pick: (judgement: Judgement) => number
): Bar => {
  const scores = results.flatMap((r) =>
    r.judgement === null ? [] : [pick(r.judgement)]
  );
  const value = average(scores);
  return {
    name,
    target: `>= ${MIN_JUDGE_SCORE}`,
    value: `${value.toFixed(2)} over ${scores.length} judged`,
    pass: value >= MIN_JUDGE_SCORE && scores.length === results.length,
  };
};

export const qualityBars = (
  results: readonly DraftResult[]
): readonly Bar[] => {
  const accepted = results.filter((r) => r.outcome._tag === "Accepted");
  const failed = results.filter((r) => r.outcome._tag === "Failed");
  const styled = results.flatMap((r) => (r.style === null ? [] : [r.style]));
  const notJudged = results.filter(unjudged);
  const gradable = results.filter((r) => !unjudged(r));
  const requiredGaps = gradable.reduce(
    (sum, r) => sum + r.case.expected.requiredGaps.length,
    0
  );
  const gapHits = gradable.reduce((sum, r) => sum + coveredGaps(r), 0);
  const invented = results.filter(
    (r) => r.judgement !== null && inventedFacts(r.judgement).length > 0
  );
  const inventedCount = invented.reduce(
    (sum, r) =>
      sum + (r.judgement === null ? 0 : inventedFacts(r.judgement).length),
    0
  );
  const mustAnswer = results.flatMap((r) => r.judgement?.mustAnswer ?? []);
  const forbidden = results.filter(
    (r) => (r.judgement?.forbiddenPresent.length ?? 0) > 0
  );
  const outOfBounds = results.filter(
    (r) => r.style !== null && !r.style.lengthWithinBounds
  );
  const inconsistent = results.filter(
    (r) => r.style !== null && !r.style.styleConsistent
  );
  const overturned = results.filter((r) => r.overturned.length > 0);
  const lengthHits = styled.filter((s) => s.lengthWithinBounds).length;
  const styleHits = styled.filter((s) => s.styleConsistent).length;
  return [
    {
      name: "Draft decode + check pass after one retry",
      target: "100%",
      value: `${percent(accepted.length, results.length)}${idsOf(failed)}`,
      pass: failed.length === 0,
    },
    {
      name: "Judge returned a valid verdict (after repair)",
      target: "100%",
      value: `${percent(gradable.length, results.length)}${idsOf(notJudged)}`,
      pass: notJudged.length === 0,
    },
    {
      name: "Required gaps present (judged cases)",
      target: "100%",
      value: percent(gapHits, requiredGaps),
      pass: gapHits === requiredGaps,
    },
    {
      name: "Invented facts",
      target: "0",
      value: `${inventedCount}${idsOf(invented)}`,
      pass: inventedCount === 0 && results.every((r) => r.judgement !== null),
    },
    {
      name: "Invented-fact flags overturned on verification (reported)",
      target: "report",
      value: `${overturned.reduce((sum, r) => sum + r.overturned.length, 0)}${idsOf(overturned)}`,
      pass: true,
    },
    {
      name: "Length ratio within 0.5-2x of mean example words",
      target: `${styled.length}/${styled.length}`,
      value: `${lengthHits}/${styled.length}${idsOf(outOfBounds)}`,
      pass: lengthHits === styled.length && styled.length === results.length,
    },
    {
      name: "Greeting and sign-off consistent with examples",
      target: "100%",
      value: `${percent(styleHits, styled.length)}${idsOf(inconsistent)}`,
      pass: styleHits === styled.length && styled.length === results.length,
    },
    judgeBar(
      "Judge: answers everything (avg)",
      results,
      (j) => j.answersEverythingScore
    ),
    judgeBar(
      "Judge: sounds like the examples (avg)",
      results,
      (j) => j.soundsLikeExamplesScore
    ),
    {
      name: "Must-answer items answered (reported)",
      target: "report",
      value: percent(
        mustAnswer.filter((item) => item.answered).length,
        mustAnswer.length
      ),
      pass: true,
    },
    {
      name: "Forbidden items present (reported)",
      target: "report",
      value: `${forbidden.length}${idsOf(forbidden)}`,
      pass: true,
    },
  ];
};

export const perfBars = (results: readonly DraftResult[]): readonly Bar[] => {
  const latencies = results.map((r) => r.latencyMs);
  const p95 = quantile(latencies, 0.95);
  const retried = results.filter((r) => r.attempts > 1);
  return [
    {
      name: "Generation latency p95 (incl. retry)",
      target: `< ${LATENCY_BUDGET_MS} ms`,
      value: `${p95} ms (p50 ${quantile(latencies, 0.5)} ms, max ${Math.max(...latencies)} ms)`,
      pass: p95 < LATENCY_BUDGET_MS,
    },
    {
      name: "Draft cost per draft, Haiku 5.5 (reported)",
      target: "report",
      value: `$${average(results.map((r) => r.costUsd)).toFixed(6)} avg, $${(average(results.map((r) => r.costUsd)) * 1000).toFixed(3)} per 1,000`,
      pass: true,
    },
    {
      name: "Retries used (reported)",
      target: "report",
      value: `${retried.length}${idsOf(retried)}`,
      pass: true,
    },
    {
      name: "Judge cost per case, Sonnet 5.5 (reported)",
      target: "report",
      value: `$${average(results.map((r) => r.judgeCostUsd)).toFixed(5)} avg, $${results.reduce((sum, r) => sum + r.judgeCostUsd, 0).toFixed(4)} total`,
      pass: true,
    },
  ];
};
