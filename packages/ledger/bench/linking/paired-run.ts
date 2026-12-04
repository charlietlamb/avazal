import { Effect } from "effect";
import type { Group } from "../../src/links/candidates";
import { type CallRecord, failedCall } from "../../src/links/cascade";
import { LinkJudge } from "../../src/links/judge";
import type { LinkInput } from "../../src/links/link-input";
import { earlierMessages } from "./paired-context";
import { type comparisonArms, cueScores, judgeGroup } from "./paired-judge";
import type { Observation } from "./paired-results";

export const runCue = (groups: readonly Group[]) =>
  groups.map((group) => ({
    group,
    scores: cueScores(group),
    allowMany: group.multi || group.source.kind === "deploy",
  }));

export const runArm = (
  groups: readonly Group[],
  arm: (typeof comparisonArms)[number],
  inputs: readonly LinkInput[]
) =>
  Effect.gen(function* () {
    const { model } = yield* LinkJudge;
    const bySubject = new Map(inputs.map((input) => [input.subject, input]));
    const judgeArm = arm.startsWith("generic") ? "generic" : "per-class";
    const pairs = yield* Effect.forEach(groups, (group) => {
      const base = { orgId: group.orgId, groups: 1, purpose: "link" as const };
      const focal = bySubject.get(group.source.subject);
      return judgeGroup(
        group,
        judgeArm,
        focal && arm.endsWith("-context") ? earlierMessages(focal, inputs) : []
      ).pipe(
        Effect.match({
          onFailure: ({ reason }) => ({
            observation: { group, scores: [] },
            call: failedCall({ ...base, questions: 0 }, model, reason),
          }),
          onSuccess: ({
            scores,
            decision,
            questions,
          }): {
            observation: Observation;
            call: CallRecord;
          } => ({
            observation: {
              group,
              scores,
              allowMany:
                group.multi ||
                (judgeArm === "generic" && group.source.kind === "deploy"),
            },
            call: {
              ...base,
              questions,
              model: decision.model,
              ms: decision.ms,
              cached: decision.cached ?? false,
              costUsd: decision.costUsd,
              failure: undefined,
              inputTokens: decision.usage.inputTokens,
              outputTokens: decision.usage.outputTokens,
            },
          }),
        })
      );
    });
    return {
      calls: pairs.map(({ call }) => call),
      observations: pairs.map(({ observation }) => observation),
    };
  }).pipe(Effect.withSpan("LinkBench.runArm"));
