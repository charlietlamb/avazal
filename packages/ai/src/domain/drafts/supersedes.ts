import {
  type Classification,
  ClassificationSource,
  LabelProbability,
  StoredTab,
} from "@avazal/schema/mail/ai";
import { Schema } from "effect";
import { sameLabels } from "../labels/label-questions";

export const StoredClassification = Schema.Struct({
  fromPerson: Schema.NullOr(Schema.Number),
  labels: Schema.Array(LabelProbability),
  needsReply: Schema.NullOr(Schema.Number),
  source: ClassificationSource,
  tab: StoredTab,
});
export type StoredClassification = typeof StoredClassification.Type;

const isModelDecision = (source: ClassificationSource) =>
  source === "jev" || source === "rule";

export const standsWithoutOverride = (
  existing: StoredClassification | undefined
) => existing !== undefined && isModelDecision(existing.source);

export const supersedes = (
  next: Classification,
  existing: StoredClassification | undefined
) => {
  if (existing === undefined) {
    return true;
  }
  if (isModelDecision(existing.source) && isModelDecision(next.source)) {
    return false;
  }
  return (
    existing.tab !== next.tab ||
    existing.source !== next.source ||
    existing.fromPerson !== next.fromPerson ||
    existing.needsReply !== next.needsReply ||
    !sameLabels(existing.labels, next.labels)
  );
};
