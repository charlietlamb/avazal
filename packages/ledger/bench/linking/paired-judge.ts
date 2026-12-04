import { Effect } from "effect";
import type { Group } from "../../src/links/candidates";
import { JudgeError, LinkJudge } from "../../src/links/judge";
import { packGroups } from "../../src/links/link-prompt";
import { genericScore, packGeneric } from "./generic-prompt";
import type { earlierMessages } from "./paired-context";

type JudgeArm = "per-class" | "generic";
export const comparisonArms = [
  "per-class",
  "generic",
  "per-class-context",
  "generic-context",
] as const;

export const classRelation = ({ source, multi }: Group) => {
  if (multi || source.kind === "deploy") {
    return "touches";
  }
  return source.kind === "thread" ? "discusses" : "implements";
};

export const cueScores = (group: Group) =>
  group.candidates.flatMap(({ mention, target }) =>
    mention && !mention.hedged
      ? [{ target: target.subject, rel: classRelation(group), p: 1 }]
      : []
  );

export const judgeGroup = (
  group: Group,
  arm: JudgeArm,
  earlier: ReturnType<typeof earlierMessages> = []
) =>
  Effect.gen(function* () {
    const judge = yield* LinkJudge;
    const packed =
      arm === "generic"
        ? packGeneric(group)
        : packGroups([group], group.candidates.length, {
            context: "rich",
            question: "pairwise",
          });
    const state = earlier.length
      ? { ...packed.state, earlierSlackMessages: earlier }
      : packed.state;
    const questions = earlier.length
      ? packed.questions.map((question) => ({
          ...question,
          instructions: `${question.instructions} Earlier Slack messages can disambiguate the focal source; prefer its own text and do not create a link just because earlier messages mention the candidate.`,
        }))
      : packed.questions;
    const decision = yield* judge.decide(state, questions);
    if (decision.model !== judge.model) {
      return yield* new JudgeError({ reason: "unexpected judge model" });
    }
    const scores = packed.names.flatMap(([, i, [name]]) => {
      const target = group.candidates[i]?.target.subject;
      if (!(name && target)) {
        return [];
      }
      if (arm === "generic") {
        const scored = genericScore(decision.answers, name);
        return scored ? [{ target, ...scored }] : [];
      }
      const p = decision.answers[name];
      return typeof p === "number" && p >= 0 && p <= 1
        ? [{ target, rel: classRelation(group), p }]
        : [];
    });
    if (scores.length !== group.candidates.length) {
      return yield* new JudgeError({ reason: "incomplete judge answer" });
    }
    const eligible =
      arm === "per-class" && group.multi
        ? scores.filter((_, index) => {
            const mention = group.candidates[index]?.mention;
            return mention && mention.kind !== "pr-number" && !mention.hedged;
          })
        : scores;
    return { scores: eligible, decision, questions: packed.questions.length };
  }).pipe(Effect.withSpan("LinkBench.judgeGroup"));
