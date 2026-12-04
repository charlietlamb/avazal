import { Array as Arr, Effect } from "effect";
import type { Group } from "./candidates";
import { LinkJudge } from "./judge";
import { type JudgeShape, packGroups } from "./link-prompt";
import {
  type Decision,
  type Routed,
  routeAll,
  type Scoring,
  settle,
} from "./route";

export type { Decision } from "./route";

export interface CallRecord {
  readonly cached: boolean;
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

export interface CascadeOptions extends Scoring {
  readonly batchMargin: number;
  readonly concurrency: number;
  readonly groupsPerCall: number;
  readonly shape?: JudgeShape;
}

const isProbability = (value: unknown): value is number =>
  typeof value === "number" && value >= 0 && value <= 1;

const batchesOf = (entries: readonly Routed[], options: CascadeOptions) =>
  Object.values(Arr.groupBy(entries, (entry) => entry.group.orgId)).flatMap(
    (list) => {
      const [close, clear] = Arr.partition(
        list,
        (entry) =>
          Math.abs(
            (entry.rows[0]?.feature ?? 0) - options.policy.suggestAbove
          ) >= options.batchMargin
      );
      return [
        ...Arr.chunksOf(clear, Math.max(1, options.groupsPerCall)),
        ...close.map((entry) => [entry]),
      ];
    }
  );

export const failedCall = (
  base: Pick<CallRecord, "purpose" | "orgId" | "groups" | "questions">,
  model: string,
  reason: string
): CallRecord => ({
  ...base,
  model,
  cached: false,
  inputTokens: 0,
  outputTokens: 0,
  costUsd: 0,
  ms: 0,
  failure: reason,
});

export const cascade = (groups: readonly Group[], options: CascadeOptions) =>
  Effect.gen(function* () {
    const judge = yield* LinkJudge;
    const routed = routeAll(groups, options);
    const toJudge = options.judge
      ? routed.filter((entry) => entry.route === "judge")
      : [];
    const judged = new Map<
      Group,
      { answers: Map<number, number>; model: string }
    >();
    const calls: CallRecord[] = [];
    yield* Effect.forEach(
      batchesOf(toJudge, options),
      (batch) => {
        const packed = packGroups(
          batch.map((entry) => ({
            ...entry.group,
            candidates: entry.rows.map((row) => row.candidate),
          })),
          options.policy.judgeBatch,
          options.shape
        );
        const base = {
          purpose: "link" as const,
          orgId: batch[0]?.group.orgId ?? "",
          groups: batch.length,
          questions: packed.questions.length,
        };
        return judge.decide(packed.state, packed.questions).pipe(
          Effect.match({
            onFailure: (error) => {
              calls.push(failedCall(base, judge.model, error.reason));
            },
            onSuccess: ({ answers, usage, costUsd, ms, model, cached }) => {
              calls.push({
                ...base,
                model,
                ...usage,
                cached: cached === true,
                costUsd,
                ms,
                failure: undefined,
              });
              for (const [g, c, keys] of packed.names) {
                const entry = batch[g];
                const values = keys.map((key) => answers[key]);
                const answer = Math.min(...values.map((v) => v ?? 0));
                if (entry && values.every(isProbability)) {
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
    const decisions: Decision[] = routed.flatMap((entry) =>
      settle(entry, judged.get(entry.group), options)
    );
    return { decisions, calls };
  });
