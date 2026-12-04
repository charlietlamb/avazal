import { Config, Effect } from "effect";
import type { LinkJudgeShape } from "../../../../src/links/judge";
import type { LinkInput } from "../../../../src/links/link-input";
import { earlierMessages } from "../../paired-context";
import { type ScoredDecision, writeEvidence } from "./decision-evidence";
import { judgeGroupShape } from "./judge-shape";
import { type Variant, variants } from "./packed-questions";
import { type JudgeView, shortlist } from "./shortlist";

export const judgeVariant = Config.literal(...variants)("JUDGE_VARIANT").pipe(
  Config.withDefault("pair-balanced")
);

export const collectDecisions = (
  focal: LinkInput,
  view: JudgeView,
  jev: LinkJudgeShape,
  variant: Variant,
  replicate?: number
) =>
  Effect.gen(function* () {
    const groups = yield* shortlist(focal, view);
    const history = earlierMessages(focal, view.events);
    const judged = yield* Effect.forEach(groups, (group) =>
      Effect.map(
        judgeGroupShape(group, jev, variant, history, replicate),
        (observations) =>
          observations.map(
            ({
              eligible,
              features,
              target,
              level,
              relation,
              confidence,
            }): ScoredDecision => {
              const meta = {
                bucket: level === "work" ? level : `${level}:${group.kind}`,
                rule: `${level}:${focal.type.split(".")[0]}:${group.kind}:${level === "work" ? "membership" : relation}`,
                multi: group.multi,
                features,
              };
              return {
                level,
                target,
                relation,
                confidence,
                abstain: !eligible,
                evidence: [writeEvidence(meta)],
                meta,
              };
            }
          )
      )
    );
    return judged.flat();
  }).pipe(Effect.withSpan("JudgeSpike.collectDecisions"));
