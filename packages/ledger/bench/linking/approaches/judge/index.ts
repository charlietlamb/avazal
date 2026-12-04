import { Effect } from "effect";
import { JudgeError } from "../../../../src/links/judge";
import type { LinkApproach } from "../../arena/contract";
import { bestDecisions } from "./decision-evidence";
import { collectDecisions, judgeVariant } from "./judge-approach";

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
      const decisions = yield* collectDecisions(focal, view, jev, variant);
      return bestDecisions(decisions).map(
        ({ level, target, relation, confidence, evidence }) => ({
          level,
          target,
          relation,
          confidence,
          evidence,
        })
      );
    }),
};

export default approach;
