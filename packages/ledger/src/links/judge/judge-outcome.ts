import { emitMetrics } from "@avazal/jev/metrics";
import { Effect } from "effect";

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
