import { Array as Arr, Effect } from "effect";
import type { Candidate, Group, TargetKind } from "./candidates";
import { type Features, featuresOf } from "./features";
import { LinkJudge } from "./judge";
import type { LinkPolicyShape } from "./policy";
import { packGroups } from "./prompts";
import {
  type ScorerWeights,
  type StackerWeights,
  scoreOf,
  stackOf,
} from "./scorer";

export type Stage = "abstain" | "accept" | "judged" | "judge-failed" | "scored";

export interface Decision {
  readonly chosen: boolean;
  readonly feature: number;
  readonly features: Features;
  readonly final: number;
  readonly judge: number | undefined;
  readonly judgeModel: string | undefined;
  readonly kind: TargetKind;
  readonly orgId: string;
  readonly source: string;
  readonly sourceKind: "thread" | "pr";
  readonly stage: Stage;
  readonly target: string;
}

export interface CallRecord {
  readonly costUsd: number;
  readonly failure: string | undefined;
  readonly groups: number;
  readonly inputTokens: number;
  readonly model: string;
  readonly ms: number;
  readonly orgId: string;
  readonly outputTokens: number;
  readonly purpose: "link" | "identity";
  readonly questions: number;
}

export interface CascadeOptions {
  readonly concurrency: number;
  readonly groupsPerCall: number;
  readonly judge: boolean;
  readonly policy: LinkPolicyShape;
  readonly stacker: StackerWeights;
  readonly weights: ScorerWeights;
}

interface Row {
  readonly candidate: Candidate;
  readonly feature: number;
  readonly features: Features;
}

interface Routed {
  readonly group: Group;
  readonly route: "abstain" | "accept" | "judge";
  readonly rows: readonly Row[];
}

interface Judged {
  readonly answers: ReadonlyMap<number, number>;
  readonly model: string;
}

const route = (
  rows: readonly Row[],
  policy: LinkPolicyShape
): Routed["route"] => {
  const [top, second] = rows;
  if (!top || top.feature < policy.abstainBelow) {
    return "abstain";
  }
  return top.feature >= policy.judgeBelow &&
    (second?.feature ?? 0) < policy.abstainBelow
    ? "accept"
    : "judge";
};

const stageOf = (
  entry: Routed,
  judged: Judged | undefined,
  options: CascadeOptions
): Stage => {
  if (entry.route !== "judge") {
    return entry.route;
  }
  if (judged) {
    return "judged";
  }
  return options.judge ? "judge-failed" : "scored";
};

const settle = (
  entry: Routed,
  judged: Judged | undefined,
  options: CascadeOptions
) => {
  const stage = stageOf(entry, judged, options);
  const answered = (i: number) =>
    stage !== "judged" || judged?.answers.has(i) === true;
  const finals = entry.rows.map((row, i) => {
    const answer = judged?.answers.get(i);
    return answer === undefined
      ? row.feature
      : stackOf(options.stacker, row.feature, answer);
  });
  const best = finals.reduce<number | undefined>(
    (at, value, i) =>
      answered(i) && (at === undefined || value > (finals[at] ?? 0)) ? i : at,
    undefined
  );
  return entry.rows.map(
    (row, i): Decision => ({
      orgId: entry.group.orgId,
      source: entry.group.source.subject,
      sourceKind: entry.group.source.kind,
      target: row.candidate.target.subject,
      kind: entry.group.kind,
      features: row.features,
      feature: row.feature,
      judge: judged?.answers.get(i),
      judgeModel: judged?.answers.has(i) ? judged.model : undefined,
      final: finals[i] ?? row.feature,
      stage,
      chosen:
        entry.route !== "abstain" &&
        stage !== "judge-failed" &&
        i === best &&
        (finals[i] ?? 0) >= options.policy.suggestAbove,
    })
  );
};

const routeAll = (groups: readonly Group[], options: CascadeOptions) =>
  groups.map((group): Routed => {
    const rows = group.candidates
      .map((candidate) => {
        const features = featuresOf(group, candidate);
        return {
          candidate,
          features,
          feature: scoreOf(options.weights, features),
        };
      })
      .sort((a, b) => b.feature - a.feature);
    return { group, rows, route: route(rows, options.policy) };
  });

const forJudge = (routed: readonly Routed[], options: CascadeOptions) =>
  options.judge
    ? routed
        .filter((entry) => entry.route === "judge")
        .map((entry) => ({
          ...entry,
          rows: entry.rows
            .filter((row) => row.feature >= options.policy.abstainBelow)
            .slice(0, options.policy.judgeBatch),
        }))
    : [];

export const batchesOf = <A extends { readonly group: Group }>(
  entries: readonly A[],
  groupsPerCall: number
) =>
  Object.values(Arr.groupBy(entries, (entry) => entry.group.orgId)).flatMap(
    (list) => Arr.chunksOf(list, Math.max(1, groupsPerCall))
  );

const isProbability = (value: unknown): value is number =>
  typeof value === "number" && value >= 0 && value <= 1;

export const cascade = (groups: readonly Group[], options: CascadeOptions) =>
  Effect.gen(function* () {
    const judge = yield* LinkJudge;
    const routed = routeAll(groups, options);
    const toJudge = forJudge(routed, options);
    const judged = new Map<
      Group,
      { answers: Map<number, number>; model: string }
    >();
    const calls: CallRecord[] = [];
    yield* Effect.forEach(
      batchesOf(toJudge, options.groupsPerCall),
      (batch) => {
        const packed = packGroups(
          batch.map((entry) => ({
            ...entry.group,
            candidates: entry.rows.map((row) => row.candidate),
          })),
          options.policy.judgeBatch
        );
        const base = {
          purpose: "link" as const,
          orgId: batch[0].group.orgId,
          groups: batch.length,
          questions: packed.questions.length,
        };
        return judge.decide(packed.state, packed.questions).pipe(
          Effect.match({
            onFailure: (error) => {
              calls.push({
                ...base,
                model: judge.model,
                inputTokens: 0,
                outputTokens: 0,
                costUsd: 0,
                ms: 0,
                failure: error.reason,
              });
            },
            onSuccess: ({ answers, usage, costUsd, ms, model }) => {
              calls.push({
                ...base,
                model,
                ...usage,
                costUsd,
                ms,
                failure: undefined,
              });
              for (const [g, c, name] of packed.names) {
                const entry = batch[g];
                const answer = answers[name];
                if (entry && isProbability(answer)) {
                  const found = judged.get(entry.group) ?? {
                    answers: new Map(),
                    model,
                  };
                  found.answers.set(c, answer);
                  judged.set(entry.group, found);
                }
              }
            },
          })
        );
      },
      { concurrency: options.concurrency, discard: true }
    );
    const judgedRows = new Map(
      toJudge.map((entry) => [entry.group, entry.rows])
    );
    const decisions = routed.flatMap((entry) =>
      settle(
        { ...entry, rows: judgedRows.get(entry.group) ?? entry.rows },
        judged.get(entry.group),
        options
      )
    );
    return { decisions, calls };
  });
