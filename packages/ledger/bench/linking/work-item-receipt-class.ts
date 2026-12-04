import { subjectKind } from "../../src/links/subject-kind";
import frozen from "./results/frozen-confirm.json";
import { ratio } from "./tally";
import type { Truth } from "./truth";
import type {
  WorkItemReceiptClass,
  WorkItemReceiptData,
  WorkItemReceiptPick,
} from "./work-item-receipt-schema";
import {
  keepsWorkItemPick,
  receiptJudgeBar,
  type WorkItemClass,
  type WorkItemRule,
} from "./work-item-rules";
import { precisionLower95, type workItemLabels } from "./work-item-score";

type Labels = ReturnType<typeof workItemLabels>;

const receiptKeeps = (
  rule: WorkItemRule,
  cls: WorkItemClass,
  pick: WorkItemReceiptPick
) =>
  rule === "twoKey"
    ? pick.stage === "judged" &&
      pick.final >= receiptJudgeBar(cls) &&
      pick.feature >= frozen.classes[cls].twoKey.retrieval
    : keepsWorkItemPick(rule, cls, {
        ...pick,
        judge: undefined,
        unembedded: false,
      });

export const workItemClassRule = (
  receipt: WorkItemReceiptData,
  rule: WorkItemRule,
  cls: WorkItemClass,
  entry: WorkItemReceiptClass,
  labels: Labels
) => {
  const counts =
    rule === "suggested"
      ? { n: entry.suggested, correct: entry.suggested - entry.wrong.length }
      : (rule === "score" ? receipt.gates : receipt.twoKeyGates)[cls];
  const picks = entry.wrong.filter((pick) => receiptKeeps(rule, cls, pick));
  if (
    !counts ||
    counts.correct + picks.length !== counts.n ||
    counts.n > entry.suggested ||
    counts.correct > entry.suggested - entry.wrong.length
  ) {
    throw new Error(
      `Receipt and frozen ${rule} rule disagree: ${receipt.corpus} ${cls}`
    );
  }
  const wrong = {
    correctItem: 0,
    exactTargetOtherRelation: 0,
    wrongItem: 0,
    unmapped: 0,
    ambiguous: 0,
  };
  for (const pick of picks) {
    const { endpoint, itemOutcome } = labels.assess(pick);
    wrong.exactTargetOtherRelation += Number(
      labels.goldEndpoints.has(endpoint)
    );
    if (itemOutcome === "correct") {
      wrong.correctItem += 1;
    } else if (itemOutcome === "wrong") {
      wrong.wrongItem += 1;
    } else {
      wrong[itemOutcome] += 1;
    }
  }
  const correct = counts.correct + wrong.correctItem;
  return {
    picks,
    omitted: counts.correct,
    rescoredExactEdgeErrors: { rows: picks.length, ...wrong },
    suggestionRows: {
      predicted: counts.n,
      exactEdgeCorrect: counts.correct,
      exactTargetCorrect: counts.correct + wrong.exactTargetOtherRelation,
      workItemCorrect: correct,
      workItemPrecision: ratio(correct, counts.n),
      workItemPrecisionLower95: precisionLower95(correct, counts.n),
    },
  };
};

export const possibleOmittedWorkItems = (
  cls: WorkItemClass,
  entry: WorkItemReceiptClass,
  labels: Labels,
  truth: Truth
) => {
  const wrongSources = new Set(entry.wrong.map((pick) => pick.source));
  if (
    wrongSources.size !== entry.wrong.length ||
    entry.wrong.some(
      (pick) =>
        truth.splitOf(pick.source) !== "test" ||
        subjectKind(pick.source) !== "message" ||
        `thread→${subjectKind(pick.target)}` !== cls ||
        pick.rel === "touches" ||
        labels.goldEdges.has(labels.assess(pick).edge)
    )
  ) {
    throw new Error(`Receipt and corpus labels disagree: ${cls}`);
  }
  const possible = new Set<string>();
  if (entry.suggested === entry.wrong.length) {
    return possible;
  }
  for (const link of truth.links) {
    if (
      link.cls !== cls ||
      truth.splitOf(link.source) !== "test" ||
      wrongSources.has(link.source)
    ) {
      continue;
    }
    const { item, itemOutcome } = labels.assess({ ...link, target: link.to });
    if (item === undefined || itemOutcome !== "correct") {
      throw new Error(
        `Cannot project omitted exact-edge hits to labelled items: ${cls}`
      );
    }
    possible.add(item);
  }
  return possible;
};
