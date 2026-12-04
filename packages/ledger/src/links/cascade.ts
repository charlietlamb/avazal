import { Chunk, Effect, Either } from "effect";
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

const decision = (
  group: Group,
  row: Row,
  fields: Pick<Decision, "judge" | "final" | "stage" | "chosen" | "judgeModel">
): Decision => ({
  orgId: group.orgId,
  source: group.source.subject,
  sourceKind: group.source.kind,
  target: row.candidate.target.subject,
  kind: group.kind,
  features: row.features,
  feature: row.feature,
  ...fields,
});

const settle = (
  entry: Routed,
  answers: ReadonlyMap<number, number> | undefined,
  options: CascadeOptions,
  model: string | undefined
): Decision[] => {
  const { group, rows } = entry;
  const finals = rows.map((row, i) => {
    const answer = answers?.get(i);
    return answer === undefined
      ? row.feature
      : stackOf(options.stacker, row.feature, answer);
  });
  const best = finals.reduce(
    (at, value, i) => (value > (finals[at] ?? 0) ? i : at),
    0
  );
  const stage: Stage =
    entry.route === "judge"
      ? answers
        ? "judged"
        : options.judge
          ? "judge-failed"
          : "scored"
      : entry.route;
  return rows.map((row, i) =>
    decision(group, row, {
      judge: answers?.get(i),
      final: finals[i] ?? row.feature,
      stage,
      judgeModel: answers?.has(i) ? model : undefined,
      chosen:
        entry.route !== "abstain" &&
        stage !== "judge-failed" &&
        i === best &&
        (finals[i] ?? 0) >= options.policy.suggestAbove,
    })
  );
};

export const cascade = (groups: readonly Group[], options: CascadeOptions) =>
  Effect.gen(function* () {
    const judge = yield* LinkJudge;
    const { policy } = options;
    const routed: Routed[] = groups.map((group) => {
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
      return { group, rows, route: route(rows, policy) };
    });
    const toJudge = options.judge
      ? routed
          .filter((entry) => entry.route === "judge")
          .map((entry) => ({
            ...entry,
            rows: entry.rows
              .filter((row) => row.feature >= policy.abstainBelow)
              .slice(0, policy.judgeBatch),
          }))
      : [];
    const judged = new Map<
      Group,
      { answers: Map<number, number>; model: string }
    >();
    const calls: CallRecord[] = [];
    const chunks = Chunk.toReadonlyArray(
      Chunk.chunksOf(
        Chunk.fromIterable(toJudge),
        Math.max(1, options.groupsPerCall)
      )
    ).map(Chunk.toReadonlyArray);
    yield* Effect.forEach(
      chunks,
      (chunk) => {
        const packed = packGroups(
          chunk.map((entry) => ({
            ...entry.group,
            candidates: entry.rows.map((row) => row.candidate),
          })),
          policy.judgeBatch
        );
        return judge.decide(packed.state, packed.questions).pipe(
          Effect.either,
          Effect.map((result) => {
            const base = {
              purpose: "link" as const,
              model: judge.model,
              groups: chunk.length,
              questions: packed.questions.length,
            };
            if (Either.isLeft(result)) {
              calls.push({
                ...base,
                inputTokens: 0,
                outputTokens: 0,
                costUsd: 0,
                ms: 0,
                failure: result.left.reason,
              });
              return;
            }
            const { answers, usage, costUsd, ms, model } = result.right;
            calls.push({
              ...base,
              model,
              ...usage,
              costUsd,
              ms,
              failure: undefined,
            });
            for (const [g, c, name] of packed.names) {
              const entry = chunk[g];
              const answer = answers[name];
              if (entry && answer !== undefined) {
                const found = judged.get(entry.group) ?? {
                  answers: new Map(),
                  model,
                };
                found.answers.set(c, answer);
                judged.set(entry.group, found);
              }
            }
          })
        );
      },
      { concurrency: options.concurrency, discard: true }
    );
    const judgedRows = new Map(
      toJudge.map((entry) => [entry.group, entry.rows])
    );
    const decisions = routed.flatMap((entry) => {
      const found = judged.get(entry.group);
      const rows = judgedRows.get(entry.group) ?? entry.rows;
      return settle({ ...entry, rows }, found?.answers, options, found?.model);
    });
    return { decisions, calls };
  });
