import { readFileSync } from "node:fs";
import frozen from "./results/frozen-confirm.json";
import type { Truth } from "./truth";
import { type OmittedWorkItems, workItemBounds } from "./work-item-bounds";
import {
  possibleOmittedWorkItems,
  workItemClassRule,
} from "./work-item-receipt-class";
import {
  decodeWorkItemReceipt,
  type WorkItemReceiptPick,
} from "./work-item-receipt-schema";
import { workItemClasses, workItemRules } from "./work-item-rules";
import {
  workItemLabels,
  workItemMetrics,
  workItemScope,
  workItemScore,
} from "./work-item-score";

export const workItemReceipt = (corpus: string, truth: Truth) => {
  const label = corpus === "confirm-spent" ? "confirm" : corpus;
  const path = `results/accuracy-${label}-${frozen.variant}-${frozen.judge}.json`;
  const receipt = decodeWorkItemReceipt(
    readFileSync(new URL(path, import.meta.url), "utf8")
  );
  if (receipt.corpus !== label) {
    throw new Error(`Unexpected corpus in ${path}`);
  }
  const labels = workItemLabels(truth);
  const classes = workItemClasses.flatMap((cls) => {
    const entry = receipt.test.classes[cls];
    return entry
      ? [
          {
            cls,
            entry,
            possible: possibleOmittedWorkItems(cls, entry, labels, truth),
          },
        ]
      : [];
  });
  const rules = Object.fromEntries(
    workItemRules.map((rule) => {
      const picks: WorkItemReceiptPick[] = [];
      const omitted: OmittedWorkItems[] = [];
      const reports = classes.map(({ cls, entry, possible }) => {
        const {
          picks: wrong,
          omitted: count,
          ...report
        } = workItemClassRule(receipt, rule, cls, entry, labels);
        if (count > possible.size) {
          throw new Error(
            `Too few eligible work items for omitted hits: ${corpus} ${cls}`
          );
        }
        picks.push(...wrong);
        omitted.push({ count, possible });
        return [cls, report];
      });
      const known = workItemScore(picks, truth);
      const knownCorrect = new Set(
        picks.flatMap((pick) => {
          const { item, itemOutcome } = labels.assess(pick);
          return itemOutcome === "correct" && item !== undefined ? [item] : [];
        })
      );
      const omittedExactCorrectRows = omitted.reduce(
        (total, part) => total + part.count,
        0
      );
      const predicted = picks.length + omittedExactCorrectRows;
      return [
        rule,
        {
          classes: Object.fromEntries(reports),
          exactDirectedEdges: workItemMetrics(
            omittedExactCorrectRows,
            predicted,
            labels.goldEdges.size
          ),
          exactDirectedTargets: workItemMetrics(
            known.exactDirectedTargets.correct + omittedExactCorrectRows,
            predicted,
            labels.goldEndpoints.size
          ),
          exactWorkItemBounds: workItemBounds(
            knownCorrect,
            known.exactWorkItems.predicted - known.exactWorkItems.correct,
            labels.goldItems.size,
            omitted
          ),
          omittedExactCorrectRows,
          fullSuggestionMetrics: omittedExactCorrectRows === 0 ? known : null,
        },
      ] as const;
    })
  );
  return {
    corpus,
    mode: "committed-receipt",
    receipt: path,
    scope: workItemScope,
    classes: Object.fromEntries(
      classes.map(({ cls, entry }) => [
        cls,
        {
          receiptExactEdges: {
            suggested: entry.suggested,
            precision: entry.precision,
            ...entry.links,
          },
          rescoredExactEdgeErrors:
            rules.suggested?.classes[cls]?.rescoredExactEdgeErrors,
        },
      ])
    ),
    fullSuggestionMetrics: rules.suggested?.fullSuggestionMetrics ?? null,
    rules,
  };
};
