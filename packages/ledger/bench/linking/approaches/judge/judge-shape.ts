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
    case "pair-expanded":
      return ["expanded"];
    default:
      return ["balanced"];
  }
};

export const judgeGroupShape = (
  group: Group,
  jev: LinkJudgeShape,
  variant: Variant,
  history: ReturnType<typeof earlierMessages> = []
) =>
  Effect.gen(function* () {
    if (group.candidates.length === 0) {
      return [];
    }
    const packed = pack(group, classRelation(group), variant);
    const responses = yield* Effect.forEach(viewsOf(variant), (view) =>
      jev.decide(
        evidenceCard(group, view, packed.targets, history),
        packed.questions
      )
    );
    if (responses.some(({ model }) => model !== jev.model)) {
      return yield* new JudgeError({
        reason: "judge model changed within the run",
      });
    }
    return yield* observationsOf(packed, responses, variant);
  }).pipe(Effect.withSpan("JudgeSpike.judgeGroup"));
