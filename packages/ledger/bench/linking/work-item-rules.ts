import type { Group } from "../../src/links/candidates";
import type { Decision } from "../../src/links/cascade";
import { stackOf } from "../../src/links/scorer";
import frozen from "./results/frozen-confirm.json";
import type { Truth } from "./truth";
import { workItemScore } from "./work-item-score";

export const workItemClasses = ["thread→pr", "thread→ticket"] as const;
export const workItemRules = ["suggested", "score", "twoKey"] as const;
export type WorkItemRule = (typeof workItemRules)[number];
export type WorkItemClass = (typeof workItemClasses)[number];

export const workItemReplayGroup = (
  group: {
    multi: Group["multi"];
    source: Pick<Group["source"], "kind" | "subject">;
  },
  truth: Pick<Truth, "splitOf">
) =>
  group.source.kind === "thread" &&
  !group.multi &&
  truth.splitOf(group.source.subject) === "test";

type RulePick = Pick<Decision, "final" | "feature"> & {
  readonly judge: number | undefined;
  readonly unembedded: boolean;
};

export const keepsWorkItemPick = (
  rule: WorkItemRule,
  cls: WorkItemClass,
  pick: RulePick
) => {
  const { score, twoKey } = frozen.classes[cls];
  if (rule === "score") {
    return pick.final >= score;
  }
  if (rule === "twoKey") {
    return (
      !pick.unembedded &&
      pick.judge !== undefined &&
      pick.feature >= twoKey.retrieval &&
      pick.judge >= twoKey.judge
    );
  }
  return true;
};

export const receiptJudgeBar = (cls: WorkItemClass) =>
  stackOf([0, 1, 0], 0.5, frozen.classes[cls].twoKey.judge);

export const workItemReplayRules = (
  decisions: readonly Decision[],
  truth: Truth
) =>
  Object.fromEntries(
    workItemRules.map((rule) => [
      rule,
      workItemScore(
        decisions.filter(
          (pick) =>
            pick.chosen &&
            pick.sourceKind === "thread" &&
            keepsWorkItemPick(rule, `thread→${pick.kind}`, pick)
        ),
        truth
      ),
    ])
  );
