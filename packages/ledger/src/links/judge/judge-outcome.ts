import { emitMetrics } from "@avazal/jev/metrics";
import { Effect } from "effect";
import type { Ranked } from "./shortlist";
import type { WorkDoc } from "./work-doc";

export type JudgeOutcome =
  | "off"
  | "no_source"
  | "no_candidates"
  | "called"
  | "failed"
  | "unmetered"
  | "safeguard";

const QUIET: ReadonlySet<JudgeOutcome> = new Set([
  "no_source",
  "no_candidates",
  "called",
]);

const rounded = (value: number) => Math.round(value * 1000) / 1000;

export const shortlistFact = (
  ranked: readonly Ranked[],
  answers: ReadonlyMap<WorkDoc, number>
) =>
  JSON.stringify(
    ranked.map(({ doc, score }) => ({
      subject: doc.subject,
      score: rounded(score),
      answer: rounded(answers.get(doc) ?? 0),
    }))
  );

export const severalFact = (
  question: string | undefined,
  answers: Readonly<Record<string, number>>
): { several?: number } => {
  const answer = question === undefined ? undefined : answers[question];
  return answer === undefined ? {} : { several: rounded(answer) };
};

export const judgeOutcome = (
  outcome: JudgeOutcome,
  facts: Record<string, string | number> = {}
) =>
  Effect.all([
    Effect.annotateCurrentSpan({ outcome, ...facts }),
    (QUIET.has(outcome) ? Effect.logInfo : Effect.logWarning)(
      "ledger judge step"
    ).pipe(Effect.annotateLogs({ outcome, ...facts })),
    emitMetrics("Avazal/Ledger", { Outcome: outcome }, { JudgeSteps: 1 }),
  ]);
