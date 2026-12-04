import { Effect } from "effect";
import { JudgeError } from "../../../../src/links/judge";
import type { LinkApproach, LinkDecision } from "../../arena/contract";
import { bestDecisions } from "./decision-evidence";
import { collectDecisions, judgeVariant } from "./judge-approach";
import type { Variant } from "./packed-questions";

const decideVariant = (
  focal: Parameters<LinkApproach["decide"]>[0],
  view: Parameters<LinkApproach["decide"]>[1],
  jev: Parameters<LinkApproach["decide"]>[2],
  variant: Variant,
  level?: LinkDecision["level"]
) =>
  collectDecisions(focal, view, jev, variant).pipe(
    Effect.map((decisions) =>
      bestDecisions(
        level
          ? decisions.filter((decision) => decision.level === level)
          : decisions
      ).map(
        ({ level: decisionLevel, target, relation, confidence, evidence }) => ({
          level: decisionLevel,
          target,
          relation,
          confidence,
          evidence,
        })
      )
    )
  );

export const approach: LinkApproach = {
  name: "judge",
  version: "1",
  decide: (focal, view, jev) =>
    Effect.gen(function* () {
      const variant = yield* judgeVariant.pipe(
        Effect.mapError(
          () => new JudgeError({ reason: "invalid JUDGE_VARIANT" })
        )
      );
      return yield* decideVariant(focal, view, jev, variant);
    }),
};

export const workJudge: LinkApproach = {
  name: "judge-work-rich",
  version: "1",
  decide: (focal, view, jev) =>
    decideVariant(focal, view, jev, "pair-rich", "work"),
};

export const exactJudge: LinkApproach = {
  name: "judge-exact-balanced",
  version: "1",
  decide: (focal, view, jev) =>
    decideVariant(focal, view, jev, "pair-balanced", "exact"),
};

export default approach;
