import { Effect } from "effect";
import type { Group } from "../../../../src/links/candidates";
import { JudgeError, type LinkJudgeShape } from "../../../../src/links/judge";
import type { earlierMessages } from "../../paired-context";
import { classRelation } from "../../paired-judge";
import { type CardView, evidenceCard } from "./cards";
import { observationsOf } from "./observations";
import { pack, type Variant } from "./packed-questions";

const viewsOf = (variant: Variant): readonly CardView[] => {
  switch (variant) {
    case "ensemble":
      return ["lean", "balanced", "timeline"];
    case "pair-lean":
      return ["lean"];
    case "pair-rich":
      return ["rich"];
    case "self-consistency":
      return Array.from({ length: 5 }, () => "balanced");
    case "prompt-ensemble":
      return ["lean", "balanced", "rich"];
    case "pair-expanded":
      return ["expanded"];
    default:
      return ["balanced"];
  }
};

const perspectives = [
  "Look for direct evidence tying the source to the candidate; prefer independently corroborated clues.",
  "Try to falsify the match using competing targets, scope differences, and negative evidence.",
  "Evaluate chronology and referents first; do not infer an exact link from work-level similarity.",
] as const;

export const judgeGroupShape = (
  group: Group,
  jev: LinkJudgeShape,
  variant: Variant,
  history: ReturnType<typeof earlierMessages> = [],
  replicate?: number
) =>
  Effect.gen(function* () {
    if (group.candidates.length === 0) {
      return [];
    }
    const packed = pack(group, classRelation(group), variant);
    const responses = yield* Effect.forEach(viewsOf(variant), (view, index) => {
      const card = evidenceCard(group, view, packed.targets, history);
      const state =
        replicate !== undefined || variant === "self-consistency"
          ? { ...card, uid: `judge-v2:${variant}:${replicate ?? 0}:${index}` }
          : card;
      const perspective =
        variant === "prompt-ensemble" ? perspectives[index] : undefined;
      return jev.decide(
        state,
        perspective
          ? packed.questions.map((question) => ({
              ...question,
              instructions: `${question.instructions} ${perspective}`,
            }))
          : packed.questions
      );
    });
    if (responses.some(({ model }) => model !== jev.model)) {
      return yield* new JudgeError({
        reason: "judge model changed within the run",
      });
    }
    return yield* observationsOf(packed, responses, variant);
  }).pipe(Effect.withSpan("JudgeSpike.judgeGroup"));
