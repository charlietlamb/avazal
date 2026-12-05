import { createHash } from "node:crypto";
import { Effect, Option } from "effect";
import { JudgeError } from "../../../src/links/judge";
import {
  conformalThreshold,
  isotonic,
  platt,
  predictionSet,
} from "../approaches/judge/calibration-fit";
import { fitCombiner } from "../approaches/judge/combiner";
import { readEvidence } from "../approaches/judge/decision-evidence";
import type { Variant } from "../approaches/judge/packed-questions";
import type { LinkDecision } from "../arena/contract";

export const policies = [
  "raw",
  "learned",
  "platt",
  "isotonic",
  "conformal",
] as const;
export type Policy = (typeof policies)[number];

interface Labelled {
  readonly decision: LinkDecision;
  readonly label: boolean;
  readonly org: string;
}
const folds = 5;
const MIN_PER_CLASS = 3;

const foldOf = (org: string) =>
  createHash("sha256").update(org).digest().readUInt32BE(0) % folds;

const bothLabels = (rows: readonly { readonly label: boolean }[]) => {
  const positives = rows.filter(({ label }) => label).length;
  return positives >= MIN_PER_CLASS && rows.length - positives >= MIN_PER_CLASS;
};

const decode = (row: Labelled) =>
  Option.map(readEvidence(row.decision.evidence[0]), (meta) => ({
    ...row,
    meta,
    p: row.decision.confidence,
    features: meta.features,
    fold: foldOf(row.org),
  }));

export type LabelledObservation = Option.Option.Value<
  ReturnType<typeof decode>
>;

export const labelled = (rows: readonly Labelled[]) =>
  Effect.forEach(rows, (row) =>
    Option.match(decode(row), {
      onNone: () =>
        Effect.fail(
          new JudgeError({ reason: "invalid spike evidence in arena results" })
        ),
      onSome: Effect.succeed,
    })
  );

const byRule = (rows: readonly LabelledObservation[]) =>
  Map.groupBy(
    rows.filter(({ decision }) => !decision.abstain),
    ({ meta }) => meta.rule
  );

const fitRules = (
  variant: Variant,
  rows: readonly LabelledObservation[],
  fold: number
) => {
  const calibrationFold = (fold + 1) % folds;
  const fit = byRule(
    rows.filter((row) => row.fold !== fold && row.fold !== calibrationFold)
  );
  const calibration = byRule(
    rows.filter((row) => row.fold === calibrationFold)
  );
  return new Map(
    Array.from(fit, ([rule, examples]) => {
      const learned =
        variant === "decomposed" && bothLabels(examples)
          ? fitCombiner(examples)
          : undefined;
      const base = (row: LabelledObservation) =>
        learned?.(row.features) ?? row.p;
      const cal = (calibration.get(rule) ?? []).map((row) => ({
        ...row,
        p: base(row),
      }));
      const supported =
        bothLabels(cal) && (variant !== "decomposed" || learned !== undefined);
      const q = conformalThreshold(Map.groupBy(cal, ({ org }) => org));
      return [
        rule,
        {
          base,
          supported,
          learned: learned !== undefined,
          platt: supported ? platt(cal) : undefined,
          isotonic: supported ? isotonic(cal) : undefined,
          q,
        },
      ] as const;
    })
  );
};

export const evaluatePolicies = (
  variant: Variant,
  rows: readonly LabelledObservation[]
) => {
  const rules = Array.from({ length: folds }, (_, fold) =>
    fitRules(variant, rows, fold)
  );
  return (policy: Policy, row: LabelledObservation) => {
    const model = rules[row.fold]?.get(row.meta.rule);
    if (policy === "raw") {
      return { confidence: row.p, abstain: row.decision.abstain === true };
    }
    if (policy === "learned" && !model?.learned) {
      return;
    }
    if (!model || (policy !== "learned" && !model.supported)) {
      return;
    }
    const p = model.base(row);
    const calibrate =
      policy === "platt" || policy === "isotonic" ? model[policy] : undefined;
    const set = policy === "conformal" ? predictionSet(p, model.q) : undefined;
    return {
      confidence: calibrate?.(p) ?? p,
      abstain:
        row.decision.abstain === true ||
        (set !== undefined && (set.length !== 1 || !set[0])),
    };
  };
};
