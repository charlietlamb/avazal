import type { Candidate, Group, TargetKind } from "./candidates";
import { type Features, featuresOf } from "./features";
import type { LinkRel } from "./link";
import type { LinkPolicyShape } from "./policy";
import {
  priorStacker,
  type ScorerWeights,
  type StackerWeights,
  scoreOf,
  stackOf,
} from "./scorer";

type Stage = "abstain" | "accept" | "judged" | "judge-failed" | "scored";

export interface Decision {
  readonly chosen: boolean;
  readonly feature: number;
  readonly features: Features;
  readonly final: number;
  readonly judge: number | undefined;
  readonly judgeModel: string | undefined;
  readonly kind: TargetKind;
  readonly orgId: string;
  readonly rel: LinkRel;
  readonly source: string;
  readonly sourceKind: Group["source"]["kind"];
  readonly stage: Stage;
  readonly target: string;
}

export interface Row {
  readonly candidate: Candidate;
  readonly feature: number;
  readonly features: Features;
}

export interface Routed {
  readonly group: Group;
  readonly route: "abstain" | "accept" | "judge";
  readonly rows: readonly Row[];
}

export interface Judged {
  readonly answers: ReadonlyMap<number, number>;
  readonly model: string;
}

export interface Scoring {
  readonly judge: boolean;
  readonly policy: LinkPolicyShape;
  readonly stacker: StackerWeights;
  readonly weights: ScorerWeights;
}

export const consensusOf = (decision: Pick<Decision, "feature" | "judge">) =>
  decision.judge === undefined
    ? decision.feature
    : stackOf(priorStacker, decision.feature, decision.judge);

const route = (
  rows: readonly Row[],
  policy: LinkPolicyShape
): Routed["route"] => {
  const [top, second] = rows;
  if (!top || top.feature < policy.abstainBelow) {
    return "abstain";
  }
  const runnerUp = second?.feature ?? 0;
  return top.feature >= policy.judgeBelow &&
    (runnerUp < policy.abstainBelow ||
      top.feature - runnerUp >= policy.acceptMargin)
    ? "accept"
    : "judge";
};

export const routeAll = (groups: readonly Group[], scoring: Scoring) =>
  groups.map((group): Routed => {
    const rows = group.candidates
      .map((candidate) => {
        const features = featuresOf(group, candidate);
        return {
          candidate,
          features,
          feature: scoreOf(scoring.weights, features),
        };
      })
      .sort((a, b) => b.feature - a.feature);
    const routed = route(rows, scoring.policy);
    return {
      group,
      route: routed,
      rows:
        routed === "judge"
          ? rows
              .filter((row) => row.feature >= scoring.policy.abstainBelow)
              .slice(0, scoring.policy.judgeBatch)
          : rows,
    };
  });

const stageOf = (
  entry: Routed,
  judged: Judged | undefined,
  scoring: Scoring
): Stage => {
  if (entry.route !== "judge") {
    return entry.route;
  }
  if (!scoring.judge) {
    return "scored";
  }
  const complete = entry.rows.every((_, i) => judged?.answers.has(i));
  return complete ? "judged" : "judge-failed";
};

const isExplicit = (candidate: Candidate) =>
  candidate.mention !== undefined &&
  candidate.mention.kind !== "pr-number" &&
  !candidate.mention.hedged;

const relOf = (entry: Routed): LinkRel => {
  if (entry.group.multi || entry.group.source.kind === "deploy") {
    return "touches";
  }
  return entry.group.source.kind === "thread" ? "discusses" : "implements";
};

export const settle = (
  entry: Routed,
  judged: Judged | undefined,
  scoring: Scoring
): Decision[] => {
  const stage = stageOf(entry, judged, scoring);
  const finals = entry.rows.map((row, i) => {
    const answer = stage === "judged" ? judged?.answers.get(i) : undefined;
    return answer === undefined
      ? row.feature
      : stackOf(scoring.stacker, row.feature, answer);
  });
  const best = finals.reduce<number | undefined>(
    (at, value, i) => (at === undefined || value > (finals[at] ?? 0) ? i : at),
    undefined
  );
  const conclusive = stage !== "abstain" && stage !== "judge-failed";
  const picked = (i: number) =>
    entry.group.multi
      ? isExplicit(entry.rows[i]?.candidate as Candidate)
      : i === best;
  return entry.rows.map((row, i) => ({
    orgId: entry.group.orgId,
    source: entry.group.source.subject,
    sourceKind: entry.group.source.kind,
    target: row.candidate.target.subject,
    kind: entry.group.kind,
    rel: relOf(entry),
    features: row.features,
    feature: row.feature,
    judge: stage === "judged" ? judged?.answers.get(i) : undefined,
    judgeModel: stage === "judged" ? judged?.model : undefined,
    final: finals[i] ?? row.feature,
    stage,
    chosen:
      conclusive &&
      picked(i) &&
      (finals[i] ?? 0) >= scoring.policy.suggestAbove,
  }));
};
